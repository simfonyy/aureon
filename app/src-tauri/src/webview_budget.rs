use std::sync::Mutex;

use tauri::{AppHandle, Manager, Runtime, Window, WindowEvent};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
};
use windows::core::Interface;
use windows::Win32::UI::WindowsAndMessaging::IsIconic;

#[derive(Default)]
pub struct WebviewBudget(Mutex<Policy>);

#[derive(Default)]
struct Policy {
    enabled: bool,
    idle: bool,
    minimized: bool,
    in_tray: bool,
}

#[derive(PartialEq, Eq, Debug, Clone, Copy)]
struct Target {
    low: bool,
    hidden: bool,
}

impl Policy {
    fn target(&self) -> Target {
        let hidden = self.enabled && (self.minimized || self.in_tray);
        Target {
            low: hidden || (self.enabled && self.idle),
            hidden,
        }
    }
}

fn update<R: Runtime>(app: &AppHandle<R>, change: impl FnOnce(&mut Policy)) {
    let state = app.state::<WebviewBudget>();
    let (previous, next) = {
        let mut policy = state.0.lock().unwrap_or_else(|e| e.into_inner());
        let previous = policy.target();
        change(&mut policy);
        (previous, policy.target())
    };
    if previous == next {
        return;
    }
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let result = window.with_webview(move |webview| unsafe {
        let controller = webview.controller();
        if previous.hidden != next.hidden {
            if let Err(error) = controller.SetIsVisible(!next.hidden) {
                eprintln!("WebView2 visibility: {error}");
            }
        }
        if previous.low != next.low {
            if let Ok(view) = controller
                .CoreWebView2()
                .and_then(|v| v.cast::<ICoreWebView2_19>())
            {
                let level = if next.low {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                };
                if let Err(error) = view.SetMemoryUsageTargetLevel(level) {
                    eprintln!("WebView2 memory target: {error}");
                }
            }
        }
    });
    if let Err(error) = result {
        eprintln!("WebView2 resource update: {error}");
    }
}

pub fn activity(app: &AppHandle, enabled: bool, idle: bool) {
    update(app, |policy| {
        policy.enabled = enabled;
        policy.idle = idle;
    });
}

pub fn tray<R: Runtime>(app: &AppHandle<R>, hidden: bool) {
    update(app, |policy| policy.in_tray = hidden);
}

pub fn window_event(window: &Window, event: &WindowEvent) {
    if window.label() != "main"
        || !matches!(event, WindowEvent::Resized(_) | WindowEvent::Focused(true))
    {
        return;
    }
    if let Ok(hwnd) = window.hwnd() {
        let minimized = unsafe { IsIconic(hwnd) }.as_bool();
        update(window.app_handle(), |policy| policy.minimized = minimized);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_minimized_or_tray_window_can_hide_the_surface() {
        let mut policy = Policy::default();
        for enabled in [false, true] {
            for idle in [false, true] {
                for minimized in [true, false] {
                    for in_tray in [true, false] {
                        policy.enabled = enabled;
                        policy.idle = idle;
                        policy.minimized = minimized;
                        policy.in_tray = in_tray;
                        let target = policy.target();
                        assert_eq!(target.hidden, enabled && (in_tray || minimized));
                        assert_eq!(target.low, enabled && (idle || in_tray || minimized));
                    }
                }
            }
        }
    }
}
