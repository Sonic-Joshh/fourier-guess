/**
 * Link between the projector window and the host screen (a second window on the laptop).
 * Uses postMessage, which works both on GitHub Pages and when the game is opened from a file.
 */
export class HostLink {
  /** @param {(msg: object) => void} onCommand called with commands from the host screen */
  constructor(onCommand) {
    this.win = null;
    this.onCommand = onCommand;
    this.last = null;
    window.addEventListener('message', (e) => {
      // only trust messages from the window we opened
      if (!this.win || e.source !== this.win || !e.data || typeof e.data !== 'object') return;
      this.onCommand(e.data);
    });
  }

  /** Open (or focus) the host window. Returns false if the browser blocked it. */
  open() {
    if (this.win && !this.win.closed) {
      this.win.focus();
      return true;
    }
    const url = location.href.split('#')[0] + '#host';
    this.win = window.open(url, 'fourier-guess-host', 'popup,width=560,height=860');
    return !!this.win;
  }

  send(state) {
    this.last = state;
    if (this.win && !this.win.closed) this.win.postMessage({ type: 'state', state }, '*');
  }
}
