export const WEBVIEW_IDLE_MS = 10_000;

export function monitorWebviewActivity(report: (idle: boolean) => void) {
  let idle: boolean | undefined;
  let deadline = 0;
  let timer: number | undefined;
  const input = ['pointerdown', 'pointermove', 'wheel', 'keydown', 'input'] as const;
  const options = { capture: true, passive: true };

  function publish(next: boolean) {
    if (idle === next) return;
    idle = next;
    report(next);
  }

  function background() {
    window.clearTimeout(timer);
    timer = undefined;
    publish(true);
  }

  function check() {
    const remaining = deadline - performance.now();
    if (remaining > 0) {
      timer = window.setTimeout(check, Math.ceil(remaining));
    } else {
      timer = undefined;
      publish(true);
    }
  }

  function interact(event?: Event) {
    if (document.hidden || (event?.type === 'pointermove' && !document.hasFocus())) return;
    deadline = performance.now() + WEBVIEW_IDLE_MS;
    if (timer === undefined) timer = window.setTimeout(check, WEBVIEW_IDLE_MS);
    publish(false);
  }

  function sync() {
    if (document.hidden || !document.hasFocus()) background();
    else interact();
  }

  for (const event of input) window.addEventListener(event, interact, options);
  window.addEventListener('blur', background);
  window.addEventListener('focus', sync);
  document.addEventListener('visibilitychange', sync);
  sync();

  return () => {
    window.clearTimeout(timer);
    for (const event of input) window.removeEventListener(event, interact, options);
    window.removeEventListener('blur', background);
    window.removeEventListener('focus', sync);
    document.removeEventListener('visibilitychange', sync);
  };
}
