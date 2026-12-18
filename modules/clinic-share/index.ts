import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

type ClinicShareModule = {
  sendFileToWhatsapp(fileUrl: string, fileName: string, phone: string, mimeType: string, text: string | null): Promise<string | null>;
};

// Só existe no Android e só depois de uma build nova (não está no Expo Go).
const native = Platform.OS === 'android' ? requireOptionalNativeModule<ClinicShareModule>('ClinicShare') : null;

/** true quando este aparelho consegue mandar o arquivo direto para a conversa. */
export const canSendFileToWhatsapp = native != null;

/**
 * Abre o WhatsApp na conversa de `phone` com o arquivo anexado.
 * Devolve false se não deu (sem módulo nativo ou WhatsApp não instalado).
 */
export async function sendFileToWhatsapp(fileUrl: string, fileName: string, phone: string, mimeType: string, text?: string): Promise<boolean> {
  if (!native) return false;
  try {
    return (await native.sendFileToWhatsapp(fileUrl, fileName, phone, mimeType, text ?? null)) != null;
  } catch {
    return false;
  }
}
