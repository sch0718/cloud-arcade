package local.cloud_arcade

import android.Manifest
import android.app.Activity
import android.bluetooth.BluetoothManager
import android.content.Context
import android.net.wifi.WifiManager
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy

@InvokeArg
class StartArgs {
  var host: Boolean = false
  var name: String = ""
}

@InvokeArg
class SendArgs {
  var text: String = ""
}

/**
 * 근처 폰 한 대와 1:1로 잇는다(블루투스·와이파이 다이렉트를 Nearby Connections가 골라 씀).
 * JS는 `next`를 계속 불러 받은 글과 연결 상태를 가져간다(오래 기다리는 호출).
 */
@TauriPlugin
class NearbyPlugin(private val activity: Activity) : Plugin(activity) {
  private val service = "local.cloud_arcade.duo"
  private val client by lazy { Nearby.getConnectionsClient(activity) }
  private var peer: String? = null
  private val queue = ArrayList<JSObject>()
  private var waiting: Invoke? = null

  private fun push(o: JSObject) {
    synchronized(queue) {
      queue.add(o)
      flush()
    }
  }

  private fun flush() {
    val w = waiting ?: return
    if (queue.isEmpty()) return
    val arr = JSArray()
    queue.forEach { arr.put(it) }
    queue.clear()
    waiting = null
    val res = JSObject()
    res.put("items", arr)
    w.resolve(res)
  }

  private fun state(s: String) {
    val o = JSObject()
    o.put("state", s)
    push(o)
  }

  private fun neededPermissions(): Array<String> {
    val list = mutableListOf<String>()
    if (Build.VERSION.SDK_INT >= 31) {
      list += Manifest.permission.BLUETOOTH_SCAN
      list += Manifest.permission.BLUETOOTH_ADVERTISE
      list += Manifest.permission.BLUETOOTH_CONNECT
    }
    if (Build.VERSION.SDK_INT >= 37) {
      list += "android.permission.ACCESS_LOCAL_NETWORK"
    }
    if (Build.VERSION.SDK_INT >= 33) {
      list += Manifest.permission.NEARBY_WIFI_DEVICES
    } else {
      list += Manifest.permission.ACCESS_FINE_LOCATION
    }
    return list.filter {
      ContextCompat.checkSelfPermission(activity, it) != PackageManager.PERMISSION_GRANTED
    }.toTypedArray()
  }

  private val payloads = object : PayloadCallback() {
    override fun onPayloadReceived(endpointId: String, payload: Payload) {
      val bytes = payload.asBytes() ?: return
      val o = JSObject()
      o.put("text", String(bytes, Charsets.UTF_8))
      push(o)
    }

    override fun onPayloadTransferUpdate(endpointId: String, update: PayloadTransferUpdate) {}
  }

  private val lifecycle = object : ConnectionLifecycleCallback() {
    override fun onConnectionInitiated(endpointId: String, info: ConnectionInfo) {
      // 둘만 쓰는 앱이라 확인 절차 없이 바로 받는다
      client.acceptConnection(endpointId, payloads)
    }

    override fun onConnectionResult(endpointId: String, result: ConnectionResolution) {
      if (result.status.isSuccess) {
        peer = endpointId
        client.stopAdvertising()
        client.stopDiscovery()
        state("connected")
      }
    }

    override fun onDisconnected(endpointId: String) {
      if (peer == endpointId) peer = null
      state("lost")
    }
  }

  /** 2026년 말부터 Nearby가 블루투스·와이파이를 대신 켜 주지 않는다. 꺼진 것을 알려 준다 */
  private fun radiosOff(): List<String> {
    val off = mutableListOf<String>()
    val bt = (activity.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
    if (bt == null || !bt.isEnabled) off += "블루투스"
    val wifi = activity.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
    if (wifi == null || !wifi.isWifiEnabled) off += "Wi-Fi"
    return off
  }

  @Command
  fun start(invoke: Invoke) {
    val args = invoke.parseArgs(StartArgs::class.java)
    val missing = neededPermissions()
    if (missing.isNotEmpty()) {
      ActivityCompat.requestPermissions(activity, missing, 7301)
      invoke.reject("권한이 필요해요", "permission")
      return
    }
    val off = radiosOff()
    if (off.isNotEmpty()) {
      invoke.reject(off.joinToString("·") + "를 켜 주세요", "radio")
      return
    }
    client.stopAllEndpoints()
    peer = null
    val strategy = Strategy.P2P_POINT_TO_POINT
    if (args.host) {
      client.startAdvertising(args.name, service, lifecycle, AdvertisingOptions.Builder().setStrategy(strategy).build())
        .addOnSuccessListener { invoke.resolve() }
        .addOnFailureListener { invoke.reject(it.message ?: "advertise failed") }
    } else {
      val discovery = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(endpointId: String, info: DiscoveredEndpointInfo) {
          client.requestConnection(args.name, endpointId, lifecycle)
        }

        override fun onEndpointLost(endpointId: String) {}
      }
      client.startDiscovery(service, discovery, DiscoveryOptions.Builder().setStrategy(strategy).build())
        .addOnSuccessListener { invoke.resolve() }
        .addOnFailureListener { invoke.reject(it.message ?: "discovery failed") }
    }
  }

  @Command
  fun send(invoke: Invoke) {
    val args = invoke.parseArgs(SendArgs::class.java)
    val p = peer
    if (p == null) {
      invoke.reject("연결이 없어요")
      return
    }
    client.sendPayload(p, Payload.fromBytes(args.text.toByteArray(Charsets.UTF_8)))
    invoke.resolve()
  }

  @Command
  fun next(invoke: Invoke) {
    synchronized(queue) {
      waiting?.resolve(JSObject().apply { put("items", JSArray()) })
      waiting = invoke
      flush()
    }
  }

  @Command
  fun stop(invoke: Invoke) {
    client.stopAdvertising()
    client.stopDiscovery()
    client.stopAllEndpoints()
    peer = null
    invoke.resolve()
  }
}
