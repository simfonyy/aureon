use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, PhysicalPosition, WebviewWindow};
use std::sync::atomic::{AtomicBool, Ordering};
static MINI_ACTIVE: AtomicBool = AtomicBool::new(false);

#[cfg(windows)]
fn outline_diameter(scale: f64, mini: bool, expanded: bool) -> i32 {
    if !mini && expanded {
        return 0;
    }
    let radius = if mini { 16.0 } else { 22.0 };
    ((radius * scale - 1.5).max(1.0) * 2.0).round() as i32
}

#[cfg(windows)]
fn update_outline(
    hwnd: windows::Win32::Foundation::HWND,
    size: tauri::PhysicalSize<u32>,
    scale: f64,
    expanded: bool,
) {
    use std::sync::Mutex;
    use windows::Win32::Graphics::Gdi::{CreateRoundRectRgn, DeleteObject, SetWindowRgn};
    static LAST: Mutex<Option<(isize, u32, u32, i32)>> = Mutex::new(None);

    if size.width == 0 || size.height == 0 {
        return;
    }
    let diameter = outline_diameter(scale, MINI_ACTIVE.load(Ordering::Acquire), expanded);
    let key = (hwnd.0 as isize, size.width, size.height, diameter);
    {
        let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
        if *last == Some(key) {
            return;
        }
        *last = Some(key);
    }
    let applied = unsafe {
        if diameter == 0 {
            SetWindowRgn(hwnd, None, true) != 0
        } else {
            let region = CreateRoundRectRgn(
                0, 0, size.width as i32 + 1, size.height as i32 + 1, diameter, diameter,
            );
            if region.is_invalid() {
                false
            } else if SetWindowRgn(hwnd, Some(region), true) == 0 {
                let _ = DeleteObject(region.into());
                false
            } else {
                true
            }
        }
    };
    if !applied {
        let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
        if *last == Some(key) {
            *last = None;
        }
    }
}

#[cfg(windows)]
pub fn apply_outline(window: &WebviewWindow) {
    if let (Ok(hwnd), Ok(size), Ok(scale)) = (window.hwnd(), window.outer_size(), window.scale_factor()) {
        let expanded = window.is_maximized().unwrap_or(false) || window.is_fullscreen().unwrap_or(false);
        update_outline(hwnd, size, scale, expanded);
    }
}

#[cfg(windows)]
pub fn resize_outline(window: &tauri::Window, event: &tauri::WindowEvent) {
    if window.label() != "main" {
        return;
    }
    let (size, scale) = match event {
        tauri::WindowEvent::Resized(size) => (*size, window.scale_factor().ok()),
        tauri::WindowEvent::ScaleFactorChanged { new_inner_size, scale_factor, .. } => (*new_inner_size, Some(*scale_factor)),
        _ => return,
    };
    if let (Ok(hwnd), Some(scale)) = (window.hwnd(), scale) {
        let expanded = window.is_maximized().unwrap_or(false) || window.is_fullscreen().unwrap_or(false);
        update_outline(hwnd, size, scale, expanded);
    }
}

#[cfg(windows)]
fn moving_window(window: windows::Win32::Foundation::HWND) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{
        GetGUIThreadInfo, GetWindowThreadProcessId, GUITHREADINFO, GUI_INMOVESIZE,
    };
    let thread = unsafe { GetWindowThreadProcessId(window, None) };
    if thread == 0 {
        return false;
    }
    let mut info = GUITHREADINFO {
        cbSize: std::mem::size_of::<GUITHREADINFO>() as u32,
        ..Default::default()
    };
    unsafe {
        GetGUIThreadInfo(thread, &mut info).is_ok()
            && (info.flags.0 & GUI_INMOVESIZE.0) != 0
            && info.hwndMoveSize == window
    }
}

const MINI_WIDTH: f64 = 396.0;
const MINI_HEIGHT: f64 = 152.0;

const MIN_WIDTH: f64 = 300.0;
const MAX_WIDTH: f64 = 720.0;
const MIN_HEIGHT: f64 = 120.0;
const MAX_HEIGHT: f64 = 420.0;

fn clamp(value: f64, min: f64, max: f64) -> f64 {
    value.max(min).min(max)
}

fn size_of(width: Option<f64>, height: Option<f64>) -> (f64, f64) {
    (
        clamp(width.unwrap_or(MINI_WIDTH), MIN_WIDTH, MAX_WIDTH),
        clamp(height.unwrap_or(MINI_HEIGHT), MIN_HEIGHT, MAX_HEIGHT),
    )
}

fn window_of(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window("main")
        .ok_or_else(|| "Окно не найдено".to_string())
}

fn force_size(win: &WebviewWindow, width: f64, height: f64) -> Result<(), String> {
    let locked = !win.is_resizable().unwrap_or(false);
    if locked {
        win.set_resizable(true).map_err(|e| e.to_string())?;
    }
    let result = win
        .set_size_constraints(Default::default())
        .and_then(|_| win.set_size(LogicalSize::new(width, height)));
    if locked {
        win.set_resizable(false).map_err(|e| e.to_string())?;
    }
    result.map_err(|e| e.to_string())
}

#[tauri::command]
pub fn enter_mini_player(
    app: AppHandle,
    width: Option<f64>,
    height: Option<f64>,
    pinned: Option<bool>,
) -> Result<(), String> {
    let win = window_of(&app)?;
    let (width, height) = size_of(width, height);

    let _ = win.unmaximize();
    win.set_resizable(false).map_err(|e| e.to_string())?;
    force_size(&win, width, height)?;
    win.set_always_on_top(pinned.unwrap_or(false)).map_err(|e| e.to_string())?;
    MINI_ACTIVE.store(true, Ordering::Release);
    #[cfg(windows)]
    apply_outline(&win);

    if let Ok(Some(monitor)) = win.current_monitor() {
        let scale = monitor.scale_factor();
        let size = monitor.size().to_logical::<f64>(scale);
        let pos = monitor.position().to_logical::<f64>(scale);
        let x = pos.x + size.width - width - 24.0;
        let y = pos.y + size.height - height - 72.0;
        let _ = win.set_position(LogicalPosition::new(x, y));
    }

    let _ = win.show();
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
pub fn resize_mini_player(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    let win = window_of(&app)?;
    let (width, height) = size_of(Some(width), Some(height));
    force_size(&win, width, height)
}

fn undocked_x(x: i32, left: i32, last_x: i32, threshold: i32) -> i32 {
    let inset = (threshold + 1).min((last_x - left) / 2);
    x.clamp(left + inset, last_x - inset)
}

#[tauri::command]
pub fn dock_mini_player(
    app: AppHandle,
    expanded: bool,
    was_docked: bool,
    width: f64,
    height: f64,
) -> Result<Option<&'static str>, String> {
    let win = window_of(&app)?;
    if !MINI_ACTIVE.load(Ordering::Acquire) {
        return Ok(None);
    }
    #[cfg(windows)]
    if win.hwnd().ok().is_some_and(moving_window) {
        return Ok(Some("moving"));
    }
    let monitor = win
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Экран мини-плеера недоступен".to_string())?;
    let area = monitor.work_area();
    let scale = monitor.scale_factor();
    let pos = win.outer_position().map_err(|e| e.to_string())?;
    let size = win.outer_size().map_err(|e| e.to_string())?;
    let left = area.position.x;
    let right = left + area.size.width as i32;
    let threshold = (16.0 * scale).round() as i32;
    let side = if (pos.x - left).abs() <= threshold {
        Some("left")
    } else if (right - pos.x - size.width as i32).abs() <= threshold {
        Some("right")
    } else {
        None
    };
    let inner = win.inner_size().map_err(|e| e.to_string())?;
    if side.is_none() && !was_docked && inner.to_logical::<f64>(scale).height >= MIN_HEIGHT - 1.0 {
        return Ok(None);
    }
    let (w, h) = if side.is_some() {
        (if expanded { 320.0 } else { 60.0 }, 60.0)
    } else {
        size_of(Some(width), Some(height))
    };
    let target = LogicalSize::new(w, h).to_physical::<u32>(scale);
    let last_x = (right - target.width as i32).max(left);
    let top = area.position.y;
    let last_y = (top + area.size.height as i32 - target.height as i32).max(top);
    let x = match side {
        Some("left") => left,
        Some("right") => last_x,
        _ => undocked_x(pos.x, left, last_x, threshold),
    };
    let destination = PhysicalPosition::new(x, pos.y.clamp(top, last_y));
    if target != inner {
        force_size(&win, w, h)?;
    }
    if destination != pos || target != inner {
        win.set_position(destination).map_err(|e| e.to_string())?;
    }
    Ok(side)
}

#[tauri::command]
pub fn pin_mini_player(app: AppHandle, pinned: bool) -> Result<(), String> {
    if !MINI_ACTIVE.load(Ordering::Acquire) {
        return Err("Мини-плеер закрыт".to_string());
    }
    window_of(&app)?.set_always_on_top(pinned).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn exit_mini_player(app: AppHandle) -> Result<(), String> {
    let win = window_of(&app)?;

    win.set_always_on_top(false).map_err(|e| e.to_string())?;
    MINI_ACTIVE.store(false, Ordering::Release);
    win.set_resizable(true).map_err(|e| e.to_string())?;
    win.set_max_size(None::<LogicalSize<f64>>)
        .map_err(|e| e.to_string())?;
    win.set_min_size(Some(LogicalSize::new(940.0, 600.0)))
        .map_err(|e| e.to_string())?;
    win.set_size(LogicalSize::new(1200.0, 800.0))
        .map_err(|e| e.to_string())?;
    #[cfg(windows)]
    apply_outline(&win);
    let _ = win.center();
    let _ = win.set_focus();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn main_and_mini_outlines_follow_dpi_and_window_mode() {
        use windows::Win32::Graphics::Gdi::{CreateRoundRectRgn, DeleteObject, PtInRegion};
        for scale in [1.0_f64, 1.25, 1.5, 1.75, 2.0] {
            assert_eq!(outline_diameter(scale, false, true), 0);
            for (mini, radius, width, height) in [(false, 22.0, 1200, 800), (true, 16.0, 300, 120), (true, 16.0, 60, 60)] {
                let d = outline_diameter(scale, mini, false);
                assert!((d as f64 / 2.0 - radius * scale + 1.5).abs() <= 0.25);
                let w = (width as f64 * scale).round() as i32;
                let h = (height as f64 * scale).round() as i32;
                unsafe {
                    let region = CreateRoundRectRgn(0, 0, w + 1, h + 1, d, d);
                    assert!(!region.is_invalid());
                    for (x, y) in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)] {
                        assert!(!PtInRegion(region, x, y).as_bool());
                    }
                    for (x, y) in [(w / 2, 0), (0, h / 2), (w - 1, h / 2), (w / 2, h - 1), (w / 2, h / 2)] {
                        assert!(PtInRegion(region, x, y).as_bool());
                    }
                    assert!(DeleteObject(region.into()).as_bool());
                }
            }
        }
    }

    #[test]
    fn wider_player_stays_outside_the_snap_zone_after_detaching() {
        for scale in [1.0_f64, 1.25, 1.5, 2.0] {
            let threshold = (16.0 * scale).round() as i32;
            let left = -1920;
            let last_x = -(396.0 * scale).round() as i32;
            for x in [left - 50, left + 100, -100] {
                let restored = undocked_x(x, left, last_x, threshold);
                assert!(restored - left > threshold && last_x - restored > threshold);
            }
        }
        assert_eq!(undocked_x(300, 30, 30, 16), 30);
    }
}
