// Game Night for Windows and macOS: one program that carries the whole app.
//
// On launch it:
//  1. keeps its files in a "GameNight-files" folder next to the exe (or in
//     %LOCALAPPDATA%\GameNight if that folder can't be written),
//  2. unpacks the app (refreshed whenever this exe carries a newer one; saved games are never touched),
//  3. finds Node.js: one it downloaded before, else the official Node.js LTS from nodejs.org,
//     checked against nodejs.org's published SHA-256 (first run only; offline after that),
//  4. starts the game server and lists the addresses other devices on the network can use,
//  5. opens the game in this computer's browser.
//
// Closing this window stops the server. Settings live in settings.ini beside the saved games.
package main

import (
	"archive/tar"
	"archive/zip"
	"bufio"
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"time"
)

//go:embed all:app
var appFS embed.FS

const (
	appName      = "Game Night"
	folderName   = "GameNight-files"
	minNodeMajor = 22
)

// Where Node.js comes from. FGN_NODE_DIST can point elsewhere (a mirror, or a test server).
var nodeDist = envOr("FGN_NODE_DIST", "https://nodejs.org/dist")

func envOr(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}

func main() {
	portFlag := flag.Int("port", 0, "port to serve on (default from settings.ini, 8614)")
	noBrowser := flag.Bool("no-browser", false, "don't open a browser window")
	dirFlag := flag.String("dir", "", "folder for the app, Node.js and saved games")
	flag.Parse()

	fmt.Printf("\n  %s\n  %s\n\n", appName, strings.Repeat("=", len(appName)))
	if err := run(*portFlag, *noBrowser, *dirFlag); err != nil {
		fmt.Printf("\n  Something went wrong: %v\n", err)
		pause()
		os.Exit(1)
	}
}

// When started by double-click, keep the window open long enough to read an error.
func pause() {
	if runtime.GOOS != "windows" || os.Getenv("FGN_NO_PAUSE") != "" {
		return
	}
	fmt.Print("\n  Press Enter to close this window.")
	bufio.NewReader(os.Stdin).ReadString('\n')
}

func run(portFlag int, noBrowser bool, dirFlag string) error {
	base, err := baseDir(dirFlag)
	if err != nil {
		return err
	}
	fmt.Printf("  Files: %s\n", base)

	settings, err := loadSettings(filepath.Join(base, "settings.ini"))
	if err != nil {
		return err
	}
	port := portFlag
	if port == 0 {
		port, _ = strconv.Atoi(settings["PORT"])
	}
	if port <= 0 || port > 65535 {
		port = 8614
	}

	appDir := filepath.Join(base, "app")
	if err := unpackApp(appDir); err != nil {
		return fmt.Errorf("unpacking the app: %w", err)
	}
	node, err := findNode(filepath.Join(base, "node"))
	if err != nil {
		return err
	}

	if !portFree(port) {
		return fmt.Errorf("port %d is already in use. Is Game Night already running? (Or change PORT in settings.ini)", port)
	}

	cmd := exec.Command(node, filepath.Join(appDir, "server.js"))
	cmd.Dir = appDir
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Env = append(os.Environ(),
		"PORT="+strconv.Itoa(port),
		"DATA_DIR="+filepath.Join(base, "data"),
		"PLAYERS="+settings["PLAYERS"],
		"GIPHY_API_KEY="+settings["GIPHY_API_KEY"],
		"NODE_ENV=production",
	)
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("starting the server: %w", err)
	}
	killWithUs(cmd.Process) // closing this window or killing the exe also stops the server

	// Stop the server on Ctrl+C.
	sig := make(chan os.Signal, 1)
	signal.Notify(sig, stopSignals...)
	stopped := make(chan struct{})
	go func() {
		<-sig
		fmt.Println("\n  Stopping...")
		close(stopped)
		cmd.Process.Kill()
	}()

	if waitForPort(port, 20*time.Second) {
		printAddresses(port)
		if !noBrowser && settings["OPEN_BROWSER"] != "no" {
			openBrowser(fmt.Sprintf("http://localhost:%d/", port))
		}
	}
	err = cmd.Wait()
	select {
	case <-stopped:
		fmt.Println("  Game Night has stopped.")
		return nil // we stopped it on purpose
	default:
	}
	if err != nil && !errors.Is(err, os.ErrProcessDone) {
		var ee *exec.ExitError
		if errors.As(err, &ee) && ee.ExitCode() != 0 && ee.ExitCode() != 1 {
			return fmt.Errorf("the server stopped: %v", err)
		}
	}
	return nil
}

// ---------- folders and settings ----------

func baseDir(override string) (string, error) {
	if override != "" {
		return override, os.MkdirAll(override, 0o755)
	}
	exe, err := os.Executable()
	if err == nil {
		dir := filepath.Join(filepath.Dir(exe), folderName)
		if os.MkdirAll(dir, 0o755) == nil && writable(dir) {
			return dir, nil
		}
	}
	// e.g. the exe sits in Program Files: fall back to the user's own app data.
	root := os.Getenv("LOCALAPPDATA")
	if root == "" {
		root, _ = os.UserConfigDir()
	}
	dir := filepath.Join(root, "GameNight")
	return dir, os.MkdirAll(dir, 0o755)
}

func writable(dir string) bool {
	f, err := os.CreateTemp(dir, ".write-test-*")
	if err != nil {
		return false
	}
	name := f.Name()
	f.Close()
	os.Remove(name)
	return true
}

const defaultSettings = `; Game Night settings. Restart the app after changing them.

; Port the game is served on. Other devices open http://<this computer's address>:PORT
PORT=8614

; Players who can't be deleted, comma separated (e.g. PLAYERS=Player1,Player2). Leave it blank and
; everyone adds themselves on the first screen ("New here? Add yourself").
PLAYERS=

; Optional: a free key from developers.giphy.com turns on GIF search in chat.
GIPHY_API_KEY=

; Open the game in this computer's browser on start: yes or no
OPEN_BROWSER=yes
`

func loadSettings(file string) (map[string]string, error) {
	if _, err := os.Stat(file); errors.Is(err, fs.ErrNotExist) {
		if err := os.WriteFile(file, []byte(strings.ReplaceAll(defaultSettings, "\n", lineEnd())), 0o644); err != nil {
			return nil, err
		}
	}
	b, err := os.ReadFile(file)
	if err != nil {
		return nil, err
	}
	out := map[string]string{"PORT": "8614", "PLAYERS": "", "OPEN_BROWSER": "yes"}
	for _, line := range strings.Split(string(b), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, ";") || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if ok {
			out[strings.ToUpper(strings.TrimSpace(k))] = strings.TrimSpace(v)
		}
	}
	out["OPEN_BROWSER"] = strings.ToLower(out["OPEN_BROWSER"])
	return out, nil
}

func lineEnd() string {
	if runtime.GOOS == "windows" {
		return "\r\n"
	}
	return "\n"
}

// ---------- the app ----------

// Unpacks the embedded app unless the same version is already there.
func unpackApp(dir string) error {
	h := sha256.New()
	var files []string
	fs.WalkDir(appFS, "app", func(p string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			files = append(files, p)
		}
		return nil
	})
	sort.Strings(files)
	for _, p := range files {
		b, _ := appFS.ReadFile(p)
		h.Write([]byte(p))
		h.Write(b)
	}
	stamp := hex.EncodeToString(h.Sum(nil))[:16]
	stampFile := filepath.Join(dir, ".version")
	if old, err := os.ReadFile(stampFile); err == nil && strings.TrimSpace(string(old)) == stamp {
		return nil
	}
	fmt.Println("  Unpacking the app...")
	os.RemoveAll(dir) // only program files live here; saved games are in ..\data
	for _, p := range files {
		b, _ := appFS.ReadFile(p)
		dst := filepath.Join(dir, filepath.FromSlash(strings.TrimPrefix(p, "app/")))
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			return err
		}
		if err := os.WriteFile(dst, b, 0o644); err != nil {
			return err
		}
	}
	return os.WriteFile(stampFile, []byte(stamp), 0o644)
}

// ---------- Node.js ----------

func nodeExe() string {
	if runtime.GOOS == "windows" {
		return "node.exe"
	}
	return "node"
}

func nodeMajor(bin string) int {
	out, err := hiddenCommand(bin, "--version").Output()
	if err != nil {
		return 0
	}
	v := strings.TrimPrefix(strings.TrimSpace(string(out)), "v")
	major, _ := strconv.Atoi(strings.SplitN(v, ".", 2)[0])
	return major
}

func findNode(dir string) (string, error) {
	local := filepath.Join(dir, nodeExe())
	if nodeMajor(local) >= minNodeMajor {
		return local, nil
	}
	fmt.Println("  First run: getting Node.js (the engine the game server runs on) from nodejs.org.")
	fmt.Println("  This happens once; after this the app works without the internet.")
	if err := downloadNode(dir); err != nil {
		return "", fmt.Errorf("getting Node.js: %w\n\n  Check this computer is online and try again", err)
	}
	if nodeMajor(local) < minNodeMajor {
		return "", errors.New("the downloaded Node.js didn't start")
	}
	return local, nil
}

type nodeRelease struct {
	Version string          `json:"version"`
	LTS     json.RawMessage `json:"lts"`
	Files   []string        `json:"files"`
}

// The build that matches this computer: win-x64, win-arm64, darwin-arm64 or darwin-x64
// (FGN_NODE_PLATFORM overrides, for tests).
func nodePlatform() string {
	if p := os.Getenv("FGN_NODE_PLATFORM"); p != "" {
		return p
	}
	if runtime.GOOS == "darwin" {
		if runtime.GOARCH == "arm64" {
			return "darwin-arm64"
		}
		return "darwin-x64"
	}
	if runtime.GOARCH == "arm64" {
		return "win-arm64"
	}
	return "win-x64"
}

// How nodejs.org lists and packs that build: Windows gets a zip with node.exe at the top,
// macOS a .tar.gz with bin/node inside.
func nodePackage(plat string) (fileTag, ext, inner string) {
	if strings.HasPrefix(plat, "darwin-") {
		return "osx-" + strings.TrimPrefix(plat, "darwin-") + "-tar", ".tar.gz", "bin/node"
	}
	return plat + "-zip", ".zip", nodeExe()
}

func downloadNode(dir string) error {
	client := &http.Client{Timeout: 10 * time.Minute}
	plat := nodePlatform()
	fileTag, ext, inner := nodePackage(plat)

	// Newest LTS release of at least Node 22 with a package for this platform.
	var releases []nodeRelease
	if err := getJSON(client, nodeDist+"/index.json", &releases); err != nil {
		return err
	}
	var pick *nodeRelease
	for i := range releases {
		r := &releases[i]
		if string(r.LTS) == "false" || len(r.LTS) == 0 {
			continue
		}
		major, _ := strconv.Atoi(strings.SplitN(strings.TrimPrefix(r.Version, "v"), ".", 2)[0])
		if major < minNodeMajor || !contains(r.Files, fileTag) {
			continue
		}
		pick = r
		break
	}
	if pick == nil {
		return errors.New("no suitable Node.js release found")
	}
	name := fmt.Sprintf("node-%s-%s", pick.Version, plat)
	zipName := name + ext

	// The checksum nodejs.org publishes for that zip.
	sums, err := getBytes(client, fmt.Sprintf("%s/%s/SHASUMS256.txt", nodeDist, pick.Version), 1<<20)
	if err != nil {
		return err
	}
	want := ""
	for _, line := range strings.Split(string(sums), "\n") {
		f := strings.Fields(line)
		if len(f) == 2 && f[1] == zipName {
			want = f[0]
		}
	}
	if want == "" {
		return fmt.Errorf("no checksum published for %s", zipName)
	}

	fmt.Printf("  Downloading Node.js %s (30 to 60 MB)...\n", pick.Version)
	data, err := getBytes(client, fmt.Sprintf("%s/%s/%s", nodeDist, pick.Version, zipName), 200<<20)
	if err != nil {
		return err
	}
	sum := sha256.Sum256(data)
	if hex.EncodeToString(sum[:]) != want {
		return errors.New("the download didn't match nodejs.org's checksum, so it wasn't used")
	}
	fmt.Println("  Checksum OK.")

	wantPath := path.Join(name, inner)
	install := func(rc io.Reader) error {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return err
		}
		tmp := filepath.Join(dir, nodeExe()+".part")
		out, err := os.OpenFile(tmp, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
		if err != nil {
			return err
		}
		if _, err := io.Copy(out, rc); err != nil {
			out.Close()
			return err
		}
		out.Close()
		os.WriteFile(filepath.Join(dir, "VERSION.txt"), []byte(pick.Version+" "+plat+"\n"), 0o644)
		return os.Rename(tmp, filepath.Join(dir, nodeExe()))
	}
	if ext == ".tar.gz" {
		gz, err := gzip.NewReader(bytes.NewReader(data))
		if err != nil {
			return err
		}
		tr := tar.NewReader(gz)
		for {
			h, err := tr.Next()
			if err == io.EOF {
				break
			}
			if err != nil {
				return err
			}
			if h.Name == wantPath && h.Typeflag == tar.TypeReg {
				return install(tr)
			}
		}
		return fmt.Errorf("%s wasn't in the download", wantPath)
	}
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return err
	}
	for _, f := range zr.File {
		if f.Name != wantPath {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			return err
		}
		defer rc.Close()
		return install(rc)
	}
	return fmt.Errorf("%s wasn't in the download", wantPath)
}

func contains(list []string, s string) bool {
	for _, x := range list {
		if x == s {
			return true
		}
	}
	return false
}

func getBytes(c *http.Client, url string, limit int64) ([]byte, error) {
	resp, err := c.Get(url)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("%s: %s", url, resp.Status)
	}
	return io.ReadAll(io.LimitReader(resp.Body, limit))
}

func getJSON(c *http.Client, url string, v any) error {
	b, err := getBytes(c, url, 20<<20)
	if err != nil {
		return err
	}
	return json.Unmarshal(b, v)
}

// ---------- network ----------

func portFree(port int) bool {
	l, err := net.Listen("tcp", ":"+strconv.Itoa(port))
	if err != nil {
		return false
	}
	l.Close()
	return true
}

func waitForPort(port int, limit time.Duration) bool {
	end := time.Now().Add(limit)
	for time.Now().Before(end) {
		c, err := net.DialTimeout("tcp", "127.0.0.1:"+strconv.Itoa(port), 300*time.Millisecond)
		if err == nil {
			c.Close()
			return true
		}
		time.Sleep(200 * time.Millisecond)
	}
	return false
}

// Lists this computer's network addresses (Wi-Fi, Ethernet, VPN) for the other players.
func lanAddresses() []string {
	var out []string
	ifaces, _ := net.Interfaces()
	for _, ifc := range ifaces {
		if ifc.Flags&net.FlagUp == 0 || ifc.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, _ := ifc.Addrs()
		for _, a := range addrs {
			ipn, ok := a.(*net.IPNet)
			if !ok || ipn.IP.To4() == nil || ipn.IP.IsLinkLocalUnicast() {
				continue
			}
			out = append(out, ipn.IP.String())
		}
	}
	return out
}

func printAddresses(port int) {
	host, _ := os.Hostname()
	fmt.Println()
	fmt.Println("  ----------------------------------------------------------")
	fmt.Println("  Game Night is running. Everyone on your network can play at:")
	fmt.Println()
	for _, ip := range lanAddresses() {
		fmt.Printf("      http://%s:%d\n", ip, port)
	}
	if host != "" {
		fmt.Printf("      http://%s:%d   (by computer name, on most home networks)\n", strings.ToLower(host), port)
	}
	fmt.Println()
	fmt.Printf("  On this computer: http://localhost:%d\n", port)
	if runtime.GOOS == "darwin" {
		fmt.Println("  If your Mac asks whether \"node\" may accept incoming connections, click Allow.")
	} else {
		fmt.Println("  If Windows asks about network access, allow it on private networks.")
	}
	fmt.Println("  Keep this window open while you play. Close it to stop the game server.")
	fmt.Println("  ----------------------------------------------------------")
	fmt.Println()
}
