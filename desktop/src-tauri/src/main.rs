// Windows'dagi reliz nusxada qo'shimcha konsol oynasi ochilmaydi.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tezdukon_desktop_lib::run()
}
