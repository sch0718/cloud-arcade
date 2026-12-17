/// 폰 두 대 대전: 안드로이드에서만 Kotlin NearbyPlugin에 이어 준다.
/// JS는 플러그인 명령 대신 아래 앱 명령을 부른다(앱 안 플러그인은 권한 목록이 없어 plugin: 호출이 막힘).
#[cfg(target_os = "android")]
mod nearby {
  use serde_json::Value;
  use tauri::{plugin::PluginHandle, Manager, Runtime, State, Wry};

  pub struct Nearby<R: Runtime>(pub PluginHandle<R>);

  pub fn init<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("nearby")
      .setup(|app, api| {
        let handle = api.register_android_plugin("local.cloud_arcade", "NearbyPlugin")?;
        app.manage(Nearby(handle));
        Ok(())
      })
      .build()
  }

  #[tauri::command]
  pub async fn nearby_call(state: State<'_, Nearby<Wry>>, cmd: String, args: Value) -> Result<Value, String> {
    state.0.run_mobile_plugin_async::<Value>(cmd, args).await.map_err(|e| e.to_string())
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default();
  #[cfg(target_os = "android")]
  let builder = builder
    .plugin(nearby::init())
    .invoke_handler(tauri::generate_handler![nearby::nearby_call]);
  builder
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
