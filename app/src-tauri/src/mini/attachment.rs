use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
use windows::Win32::UI::WindowsAndMessaging::{
    GetAncestor, GetClassNameW, GetForegroundWindow, GetShellWindow, GetWindow, GetWindowLongPtrW,
    GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindowVisible, SetWindowPos, GA_ROOT,
    GWL_EXSTYLE, GW_HWNDNEXT, HWND_TOP, SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    SWP_NOZORDER, SWP_SHOWWINDOW, WS_EX_TOOLWINDOW,
};

static PIN: Mutex<Option<Attachment>> = Mutex::new(None);
static GENERATION: AtomicU64 = AtomicU64::new(0);

struct Attachment {
    target: isize,
    process: u32,
    mini: isize,
    offset: (i32, i32),
    previous_position: (i32, i32),
    previous_host: RECT,
    hidden: bool,
    last_foreground: isize,
}

fn hwnd(raw: isize) -> HWND {
    HWND(raw as *mut _)
}

fn rect(window: HWND) -> Option<RECT> {
    let mut bounds = RECT::default();
    unsafe { GetWindowRect(window, &mut bounds).ok()?; }
    Some(bounds)
}

fn process_of(window: HWND) -> u32 {
    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&mut pid)); }
    pid
}

fn cloaked(window: HWND) -> bool {
    let mut value: u32 = 0;
    unsafe {
        DwmGetWindowAttribute(window, DWMWA_CLOAKED, (&mut value as *mut u32).cast(), 4).is_ok()
            && value != 0
    }
}

fn under_mini(mini: HWND, mini_rect: RECT) -> Option<(HWND, u32, RECT)> {
    let x = mini_rect.left + (mini_rect.right - mini_rect.left) / 2;
    let y = mini_rect.top + (mini_rect.bottom - mini_rect.top) / 2;
    let mut window = mini;
    for _ in 0..512 {
        window = unsafe { GetWindow(window, GW_HWNDNEXT).ok()? };
        let pid = process_of(window);
        if pid == 0 || pid == std::process::id() || unsafe {
            !IsWindowVisible(window).as_bool() || IsIconic(window).as_bool()
                || window == GetShellWindow()
                || GetWindowLongPtrW(window, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW.0 != 0
        } { continue; }
        let Some(bounds) = rect(window) else { continue };
        if x < bounds.left || y < bounds.top || x >= bounds.right || y >= bounds.bottom || cloaked(window) { continue; }
        let mut class = [0u16; 96];
        let len = unsafe { GetClassNameW(window, &mut class) } as usize;
        if matches!(String::from_utf16_lossy(&class[..len]).as_str(),
            "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") { continue; }
        return Some((window, pid, bounds));
    }
    None
}

fn show_without_focus(window: HWND) {
    unsafe {
        let _ = SetWindowPos(window, None, 0, 0, 0, 0,
            SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
    }
}

impl Attachment {
    fn tick(&mut self, foreground: HWND) -> bool {
        let target = hwnd(self.target);
        let mini = hwnd(self.mini);
        if process_of(target) != self.process || process_of(mini) != std::process::id() {
            return false;
        }
        let foreground = unsafe { GetAncestor(foreground, GA_ROOT) };
        let visible = (foreground == mini || foreground == target)
            && unsafe { IsWindowVisible(target).as_bool() && !IsIconic(target).as_bool() } && !cloaked(target);
        if !visible {
            if !self.hidden {
                unsafe {
                    let _ = SetWindowPos(mini, None, 0, 0, 0, 0,
                        SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_HIDEWINDOW);
                }
                self.hidden = true;
            }
            self.last_foreground = foreground.0 as isize;
            return true;
        }
        let (Some(host), Some(player)) = (rect(target), rect(mini)) else { return true };
        let current = (player.left, player.top);
        if !self.hidden && current != self.previous_position {
            self.offset = (current.0 - self.previous_host.left, current.1 - self.previous_host.top);
        }
        let x = (host.left + self.offset.0).clamp(host.left, (host.right - (player.right - player.left)).max(host.left));
        let y = (host.top + self.offset.1).clamp(host.top, (host.bottom - (player.bottom - player.top)).max(host.top));
        let lift = self.hidden || foreground.0 as isize != self.last_foreground;
        if lift || (x, y) != current {
            let mut flags = SWP_NOACTIVATE | SWP_NOSIZE | SWP_SHOWWINDOW;
            if !lift { flags |= SWP_NOZORDER; }
            unsafe { let _ = SetWindowPos(mini, Some(HWND_TOP), x, y, 0, 0, flags); }
        }
        self.hidden = false;
        self.previous_position = (x, y);
        self.previous_host = host;
        self.last_foreground = foreground.0 as isize;
        true
    }
}

pub(super) fn active() -> bool {
    PIN.lock().unwrap_or_else(|e| e.into_inner()).is_some()
}

pub(super) fn detach(reveal: bool) -> bool {
    let mut slot = PIN.lock().unwrap_or_else(|e| e.into_inner());
    let Some(pin) = slot.take() else { return false };
    GENERATION.fetch_add(1, Ordering::AcqRel);
    drop(slot);
    if reveal && pin.hidden { show_without_focus(hwnd(pin.mini)); }
    true
}

pub(super) fn attach(app: AppHandle, mini: HWND) -> Result<(), String> {
    let player = rect(mini).ok_or("Не удалось определить положение мини-плеера")?;
    let (target, pid, bounds) = under_mini(mini, player)
        .ok_or("Перетащи мини-плеер на нужное окно и нажми булавку ещё раз")?;
    let mut pin = Attachment {
        mini: mini.0 as isize, target: target.0 as isize, process: pid,
        offset: (player.left - bounds.left, player.top - bounds.top),
        previous_position: (player.left, player.top), previous_host: bounds,
        hidden: false, last_foreground: 0,
    };
    if !pin.tick(unsafe { GetForegroundWindow() }) {
        return Err("Выбранное окно уже закрылось".to_string());
    }
    *PIN.lock().unwrap_or_else(|e| e.into_inner()) = Some(pin);
    let generation = GENERATION.fetch_add(1, Ordering::AcqRel) + 1;
    tauri::async_runtime::spawn(async move {
        while GENERATION.load(Ordering::Acquire) == generation {
            tokio::time::sleep(Duration::from_millis(80)).await;
            let app_handle = app.clone();
            let (done, wait) = tokio::sync::oneshot::channel();
            if app.run_on_main_thread(move || {
                if GENERATION.load(Ordering::Acquire) == generation {
                    let valid = PIN.lock().unwrap_or_else(|e| e.into_inner())
                        .as_mut().is_some_and(|pin| pin.tick(unsafe { GetForegroundWindow() }));
                    if !valid && detach(true) { let _ = app_handle.emit_to("main", "mini://detached", ()); }
                }
                let _ = done.send(());
            }).is_err() || wait.await.is_err() { break; }
        }
    });
    Ok(())
}
