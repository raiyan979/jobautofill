// Document parser — runs in renderer via preload bridge

export async function parseDocument(
  filePath: string,
  readFile: (path: string) => Promise<{ content: string; type: string }>
): Promise<string> {
  const { content } = await readFile(filePath);
  return content;
}
