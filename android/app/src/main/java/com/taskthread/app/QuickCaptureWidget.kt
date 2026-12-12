package com.taskthread.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/** Static shortcuts. No worker, account access, or private data on the launcher. */
class QuickCaptureWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val views = RemoteViews(context.packageName, R.layout.quick_capture_widget)
    fun shortcut(viewId: Int, action: String) {
      // The explicit component avoids publishing a new scheme handler. Different
      // data URIs keep the four PendingIntents distinct across launcher updates.
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("taskthread://widget/$action"),
        context, MainActivity::class.java)
      views.setOnClickPendingIntent(viewId,
        PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE))
    }
    shortcut(R.id.widget_home, "home")
    shortcut(R.id.widget_task, "task")
    shortcut(R.id.widget_voice, "voice")
    shortcut(R.id.widget_chat, "chat")
    manager.updateAppWidget(ids, views)
  }
}
