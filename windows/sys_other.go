//go:build !windows

package main

import (
	"os"
	"os/exec"
	"runtime"
)

// Non-Windows builds exist for testing the launcher; the server is stopped by the signal handler.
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
