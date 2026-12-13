//go:build !windows

package main

import (
	"os"
	"os/exec"
	"runtime"
	"syscall"
)

// On macOS (and Linux, for tests) the server is stopped by the signal handler: Ctrl+C, closing the
// Terminal window (hang-up) or a plain kill.
var stopSignals = []os.Signal{os.Interrupt, syscall.SIGTERM, syscall.SIGHUP}

func killWithUs(p *os.Process) {}

func openBrowser(url string) {
	if os.Getenv("FGN_NO_BROWSER") != "" {
		return
	}
	if runtime.GOOS == "darwin" {
		exec.Command("open", url).Start()
		return
	}
	exec.Command("xdg-open", url).Start()
}

func hiddenCommand(name string, args ...string) *exec.Cmd { return exec.Command(name, args...) }
