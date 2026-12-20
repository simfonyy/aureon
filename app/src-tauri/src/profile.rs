use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[cfg(windows)]
struct WindowsProfile {
    data: PathBuf,
    cache: PathBuf,
}

pub fn data_dir(app: &AppHandle) -> tauri::Result<PathBuf> {
    #[cfg(windows)]
    return Ok(app.state::<WindowsProfile>().data.clone());
    #[cfg(not(windows))]
    app.path().app_data_dir()
}

pub fn cache_dir(app: &AppHandle) -> tauri::Result<PathBuf> {
    #[cfg(windows)]
    return Ok(app.state::<WindowsProfile>().cache.clone());
    #[cfg(not(windows))]
    app.path().app_cache_dir()
}

#[cfg(windows)]
fn migrate(old: PathBuf, preview: bool) -> std::io::Result<PathBuf> {
    let parent = old.parent().ok_or(std::io::ErrorKind::InvalidInput)?;
    let root = parent.join("Aureon");
    let target = root.join(if preview { "Preview" } else { "Desktop" });
    if !target.try_exists()? {
        std::fs::create_dir_all(&root)?;
        let previous_preview = parent.join("app.nightlezz.devs.v2-preview");
        let source = if preview && previous_preview.try_exists()? { &previous_preview } else { &old };
        if source.try_exists()? {
            std::fs::rename(source, &target)?;
        } else {
            std::fs::create_dir_all(&target)?;
        }
    }
    Ok(target)
}

#[cfg(windows)]
pub fn set_taskbar_identity(identifier: &str) -> windows::core::Result<()> {
    use windows::{core::HSTRING, Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID};
    unsafe { SetCurrentProcessExplicitAppUserModelID(&HSTRING::from(identifier)) }
}

#[cfg(windows)]
fn set_taskbar_icon(hwnd: windows::Win32::Foundation::HWND) -> windows::core::Result<()> {
    use windows::Win32::{
        Foundation::{LPARAM, WPARAM},
        System::LibraryLoader::GetModuleHandleW,
        UI::WindowsAndMessaging::{LoadIconW, SendMessageW, ICON_BIG, IDI_APPLICATION, WM_SETICON},
    };
    unsafe {
        let module = GetModuleHandleW(None)?;
        let icon = LoadIconW(Some(module.into()), IDI_APPLICATION)?;
        SendMessageW(hwnd, WM_SETICON, Some(WPARAM(ICON_BIG as usize)), Some(LPARAM(icon.0 as isize)));
    }
    Ok(())
}

#[cfg(windows)]
pub fn open_main(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let preview = app.config().identifier.ends_with("v2-preview");
    let cache = migrate(app.path().app_local_data_dir()?, preview)?;
    let data = migrate(app.path().app_data_dir()?, preview)?;
    app.manage(WindowsProfile { data, cache: cache.clone() });
    let window = app.config().app.windows.iter().find(|w| w.label == "main")
        .ok_or("Missing main window configuration")?;
    let main = tauri::WebviewWindowBuilder::from_config(app, window)?.data_directory(cache).build()?;
    crate::mini::apply_outline(&main);
    if let Err(error) = set_taskbar_icon(main.hwnd()?) {
        eprintln!("Could not set the Aureon taskbar icon: {error}");
    }
    Ok(())
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn previous_preview_profile_follows_the_new_app_id() {
        let temp = tempfile::tempdir().unwrap();
        let previous = temp.path().join("app.nightlezz.devs.v2-preview");
        std::fs::create_dir(&previous).unwrap();
        std::fs::write(previous.join("settings"), "existing").unwrap();
        let path = migrate(temp.path().join("app.aureon.v2-preview"), true).unwrap();
        assert_eq!(std::fs::read_to_string(path.join("settings")).unwrap(), "existing");
    }

    #[test]
    fn migration_is_repeatable_and_keeps_existing_profiles() {
        let temp = tempfile::tempdir().unwrap();
        let old = temp.path().join("old");
        std::fs::create_dir(&old).unwrap();
        std::fs::write(old.join("settings"), "one").unwrap();
        let new = migrate(old.clone(), true).unwrap();
        assert_eq!(std::fs::read_to_string(new.join("settings")).unwrap(), "one");
        std::fs::create_dir(&old).unwrap();
        std::fs::write(old.join("settings"), "two").unwrap();
        assert_eq!(migrate(old.clone(), true).unwrap(), new);
        assert_eq!(std::fs::read_to_string(old.join("settings")).unwrap(), "two");
    }
}
