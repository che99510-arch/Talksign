import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const EXPORT_FILE_NAME = 'bridgesign-data.json';

export async function shareDataExport(data: unknown): Promise<void> {
  const file = new File(Paths.cache, EXPORT_FILE_NAME);
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(data, null, 2));
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Save your BridgeSign data',
  });
}
