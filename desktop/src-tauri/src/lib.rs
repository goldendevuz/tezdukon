//! Tezdukon paneli alohida oynada. Sahifa saytning o'zidan ochiladi: birinchi kirishdan
//! keyin service worker va lokal navbat tufayli internetsiz ham ishlaydi, yangilanishlar
//! esa ilovani qayta o'rnatmasdan yetib keladi. Sahifaga tizimga kirish huquqi (IPC) berilmaydi.

use tauri::{webview::NewWindowResponse, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

const PANEL: &str = "https://tezdukon.uz/panel/";
const HOST: &str = "tezdukon.uz";

/// Oyna ichida qoladigan manzillar. `blob:` — chek surati va CSV fayli.
fn stays_inside(url: &Url) -> bool {
    match url.scheme() {
        "blob" | "data" | "about" => true,
        "https" => url.host_str() == Some(HOST),
        _ => false,
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let navigation = app.handle().clone();
            let popup = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(PANEL.parse()?))
                .title("Tezdukon")
                .inner_size(1280.0, 820.0)
                .min_inner_size(380.0, 600.0)
                .center()
                // Tashqi havolalar (xarita, telefon) tizim dasturlarida ochiladi
                .on_navigation(move |url| {
                    if stays_inside(url) {
                        return true;
                    }
                    let _ = navigation.opener().open_url(url.as_str(), None::<&str>);
                    false
                })
                .on_new_window(move |url, _| {
                    if url.scheme() == "blob" {
                        return NewWindowResponse::Allow;
                    }
                    let _ = popup.opener().open_url(url.as_str(), None::<&str>);
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Tezdukon ishga tushmadi");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_our_site_stays_inside() {
        let inside = |u: &str| stays_inside(&u.parse().unwrap());
        assert!(inside("https://tezdukon.uz/panel/orders"));
        assert!(inside("blob:https://tezdukon.uz/1"));
        assert!(!inside("http://tezdukon.uz/panel/"));
        assert!(!inside("https://tezdukon.uz.example.com/"));
        assert!(!inside("tel:+998901234567"));
        assert!(!inside("https://yandex.uz/maps/"));
    }
}
