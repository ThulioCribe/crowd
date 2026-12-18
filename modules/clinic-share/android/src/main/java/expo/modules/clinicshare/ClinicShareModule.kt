package expo.modules.clinicshare

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

// Abre o WhatsApp já na conversa de `phone` (só dígitos, com DDI) com o
// arquivo anexado. O extra "jid" não é documentado pelo WhatsApp: se uma
// versão o ignorar, o WhatsApp abre com o arquivo e pede para escolher a
// conversa. Devolve o pacote usado, ou null se o WhatsApp não estiver instalado.
class ClinicShareModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ClinicShare")

    AsyncFunction("sendFileToWhatsapp") { fileUrl: String, fileName: String, phone: String, mimeType: String, text: String? ->
      val path = Uri.parse(fileUrl).path ?: throw IllegalArgumentException("Arquivo inválido")
      // Copia com um nome legível: é o nome que o consultório vê no WhatsApp.
      val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "-").ifBlank { "arquivo" }
      val dir = File(context.cacheDir, "clinic-share").apply { mkdirs() }
      val named = File(path).copyTo(File(dir, safeName), overwrite = true)
      // Mesmo provedor que o expo-sharing já registra (cobre a pasta de cache).
      val contentUri = FileProvider.getUriForFile(
        context,
        context.applicationInfo.packageName + ".SharingFileProvider",
        named
      )
      val digits = phone.filter { it.isDigit() }

      for (pkg in listOf("com.whatsapp", "com.whatsapp.w4b")) {
        val intent = Intent(Intent.ACTION_SEND).apply {
          type = mimeType
          setPackage(pkg)
          putExtra(Intent.EXTRA_STREAM, contentUri)
          clipData = ClipData.newRawUri("", contentUri)
          if (!text.isNullOrBlank()) putExtra(Intent.EXTRA_TEXT, text)
          if (digits.isNotEmpty()) putExtra("jid", "$digits@s.whatsapp.net")
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        try {
          context.grantUriPermission(pkg, contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
          appContext.throwingActivity.startActivity(intent)
          return@AsyncFunction pkg
        } catch (_: ActivityNotFoundException) {
          continue
        } catch (_: IllegalArgumentException) {
          continue
        }
      }
      return@AsyncFunction null
    }
  }
}
