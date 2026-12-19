package com.taskthread.app

import java.net.InetAddress

// Used by HTTPS feeds and mail before connecting to a resolved host.
internal fun publicAddress(ip: InetAddress): Boolean {
  if (ip.isAnyLocalAddress || ip.isLinkLocalAddress || ip.isLoopbackAddress ||
      ip.isSiteLocalAddress || ip.isMulticastAddress) return false
  val bytes = ip.address.map { it.toInt() and 255 }
  val (a, b) = bytes
  if (bytes.size == 16) return a in 32..63 && !(a == 32 && b == 2)
  return a in 1..223 && !(a == 100 && b in 64..127) &&
    !(a == 198 && b in 18..19) && !(a == 192 && b == 0)
}
