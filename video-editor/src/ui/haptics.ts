// Haptisches Feedback: Android über navigator.vibrate, iOS 18+ über den
// Safari-Trick mit <input type="checkbox" switch> (löst eine Haptik aus).
let label: HTMLLabelElement | null = null;

function iosSwitch() {
  if (!label) {
    label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
  }
  label.click();
}

export const hapticsEnabled = () => { try { return localStorage.getItem('seacut.haptics') !== 'off'; } catch { return true; } };

export function haptic(kind: 'tick' | 'tap' | 'heavy' = 'tap') {
  if (!hapticsEnabled()) return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'heavy' ? 25 : kind === 'tick' ? 5 : 10);
      return;
    }
    if (/iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document) iosSwitch();
  } catch {
    /* ohne Haptik weiter */
  }
}
