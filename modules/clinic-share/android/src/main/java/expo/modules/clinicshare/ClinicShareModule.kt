package expo.modules.clinicshare

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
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

  // "Salvar como" em andamento: o arquivo a copiar e quem espera a resposta.
  private var pendingSave: Pair<File, Promise>? = null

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

    // Abre o "Salvar como" do Android (já com o nome do arquivo). O paciente
    // escolhe a pasta, normalmente Downloads. Resolve true se salvou.
    AsyncFunction("saveFileAs") { fileUrl: String, fileName: String, mimeType: String, promise: Promise ->
      if (pendingSave != null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      val path = Uri.parse(fileUrl).path ?: throw IllegalArgumentException("Arquivo inválido")
      val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = mimeType
        putExtra(Intent.EXTRA_TITLE, fileName)
      }
      pendingSave = File(path) to promise
      try {
        appContext.throwingActivity.startActivityForResult(intent, SAVE_REQUEST_CODE)
      } catch (e: ActivityNotFoundException) {
        pendingSave = null
        promise.resolve(false)
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != SAVE_REQUEST_CODE) return@OnActivityResult
      val (source, promise) = pendingSave ?: return@OnActivityResult
      pendingSave = null
      val target = payload.data?.data
      if (payload.resultCode != Activity.RESULT_OK || target == null) {
        promise.resolve(false)
        return@OnActivityResult
      }
      try {
        context.contentResolver.openOutputStream(target)?.use { out ->
          source.inputStream().use { it.copyTo(out) }
        } ?: throw IllegalStateException("Não foi possível abrir o destino")
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("ERR_SAVE", "Não foi possível salvar o arquivo", e)
      }
    }
  }

  companion object {
    private const val SAVE_REQUEST_CODE = 7311
  }
}
