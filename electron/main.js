const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const PDFDocument = require('pdfkit');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#09090b',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../.next/export/index.html'));
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// IPC Handlers
ipcMain.handle('dialog:openFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [
      { name: 'Documents', extensions: ['pdf', 'docx', 'txt'] },
    ],
  });
  return result;
});

ipcMain.handle('file:read', async (event, filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  const buffer = fs.readFileSync(filePath);

  if (ext === '.pdf') {
    const data = await pdfParse(buffer);
    return { content: data.text, type: 'pdf' };
  } else if (ext === '.docx') {
    const mammoth = require('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    return { content: result.value, type: 'docx' };
  } else {
    return { content: buffer.toString('utf-8'), type: 'txt' };
  }
});

ipcMain.handle('dialog:saveFile', async (event, { defaultName }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName || 'tailored-resume.pdf',
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  return result;
});

ipcMain.handle('pdf:generate', async (event, { content, filePath }) => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: { Title: 'Tailored Resume' },
    });

    const writeStream = fs.createWriteStream(filePath);
    doc.pipe(writeStream);

    // Styling
    const fontSize = 11;
    const lineHeight = 18;
    const contentWidth = doc.page.width - 100;

    // Split content into lines and render
    const lines = content.split('\n');
    let y = 50;

    lines.forEach((line) => {
      if (y > doc.page.height - 50) {
        doc.addPage();
        y = 50;
      }

      if (line.trim() === '') {
        y += lineHeight * 0.5;
        return;
      }

      // Bold headers detection (all caps lines)
      if (line === line.toUpperCase() && line.trim().length > 0 && line.trim().length < 30) {
        doc.font('Helvetica-Bold').fontSize(12).text(line, 50, y, { width: contentWidth });
        y += lineHeight * 1.3;
      } else {
        doc.font('Helvetica').fontSize(fontSize).text(line, 50, y, { width: contentWidth });
        y += lineHeight;
      }
    });

    doc.end();

    writeStream.on('finish', () => resolve(true));
    writeStream.on('error', reject);
  });
});
