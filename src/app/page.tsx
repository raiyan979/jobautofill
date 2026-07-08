'use client';

import { useState, useCallback } from 'react';
import { FileUp, FileText, Sparkles, Download, Trash2, AlertCircle } from 'lucide-react';
import { processWithAI } from '@/lib/ai';
import clsx from 'clsx';
import styles from './page.module.css';

declare global {
  interface Window {
    electronAPI: {
      openFile: () => Promise<{ canceled: boolean; filePaths: string[] }>;
      readFile: (path: string) => Promise<{ content: string; type: string }>;
      saveFile: (data: { defaultName: string }) => Promise<{ canceled: boolean; filePath: string }>;
      generatePDF: (data: { content: string; filePath: string }) => Promise<boolean>;
    };
  }
}

type AppState = 'idle' | 'processing' | 'ready' | 'generating' | 'done';

export default function Home() {
  const [state, setState] = useState<AppState>('idle');
  const [resumeContent, setResumeContent] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [tailoredContent, setTailoredContent] = useState('');
  const [error, setError] = useState('');
  const [matchScore, setMatchScore] = useState<number | null>(null);

  const handleUploadResume = useCallback(async () => {
    if (!window.electronAPI) return;
    const result = await window.electronAPI.openFile();
    if (result.canceled || !result.filePaths?.[0]) return;

    const { content } = await window.electronAPI.readFile(result.filePaths[0]);
    setResumeContent(content);
    setError('');
  }, []);

  const handleTailor = useCallback(async () => {
    if (!resumeContent || !jobDescription) {
      setError('Please upload a resume and enter a job description');
      return;
    }

    setState('processing');
    setError('');

    try {
      const result = await processWithAI(resumeContent, jobDescription);
      setTailoredContent(result.content);
      setMatchScore(result.score);
      setState('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI processing failed');
      setState('idle');
    }
  }, [resumeContent, jobDescription]);

  const handleExport = useCallback(async () => {
    if (!tailoredContent) return;

    setState('generating');
    try {
      if (window.electronAPI) {
        const result = await window.electronAPI.saveFile({
          defaultName: 'tailored-resume.pdf',
        });
        if (!result.canceled && result.filePath) {
          await window.electronAPI.generatePDF({
            content: tailoredContent,
            filePath: result.filePath,
          });
          setState('done');
        } else {
          setState('ready');
        }
      } else {
        // Browser fallback — download as text file
        const blob = new Blob([tailoredContent], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'tailored-resume.txt';
        a.click();
        URL.revokeObjectURL(url);
        setState('done');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF generation failed');
      setState('ready');
    }
  }, [tailoredContent]);

  const handleReset = useCallback(() => {
    setResumeContent('');
    setJobDescription('');
    setTailoredContent('');
    setMatchScore(null);
    setError('');
    setState('idle');
  }, []);

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <div className={styles.logo}>
          <span className={styles.logoIcon}>JT</span>
          <span className={styles.logoText}>Job Tailor</span>
        </div>
        <p className={styles.tagline}>ATS-optimized resume crafting</p>
      </header>

      <div className={styles.workspace}>
        <section className={styles.inputPanel}>
          <div className={styles.panelHeader}>
            <h2>Input</h2>
            {resumeContent && <button onClick={handleReset} className={styles.resetBtn}><Trash2 size={14} /></button>}
          </div>

          <div className={styles.uploadArea} onClick={handleUploadResume}>
            <FileUp size={24} />
            <span>{resumeContent ? 'Resume loaded' : 'Upload resume'}</span>
            <span className={styles.formats}>PDF · DOCX · TXT</span>
          </div>

          <div className={styles.divider} />

          <label className={styles.sectionLabel}>Job Description</label>
          <textarea
            className={styles.textarea}
            placeholder="Paste the job description here..."
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            rows={12}
          />

          {error && (
            <div className={styles.error}>
              <AlertCircle size={14} />
              {error}
            </div>
          )}

          <button
            onClick={handleTailor}
            disabled={!resumeContent || !jobDescription || state === 'processing'}
            className={clsx(styles.btn, styles.btnPrimary)}
          >
            <Sparkles size={16} />
            {state === 'processing' ? 'Analyzing...' : 'Tailor Resume'}
          </button>
        </section>

        <section className={styles.outputPanel}>
          <div className={styles.panelHeader}>
            <h2>Output</h2>
            {matchScore !== null && (
              <div className={styles.score}>
                <span className={styles.scoreLabel}>Match</span>
                <span className={clsx(styles.scoreValue, matchScore >= 70 && styles.scoreHigh)}>
                  {matchScore}%
                </span>
              </div>
            )}
          </div>

          {tailoredContent ? (
            <div className={styles.preview}>
              <div className={styles.previewContent}>
                {tailoredContent.split('\n').map((line, i) => (
                  <p key={i}>{line || '\u00A0'}</p>
                ))}
              </div>
            </div>
          ) : (
            <div className={styles.placeholder}>
              <FileText size={32} />
              <span>Tailored content will appear here</span>
            </div>
          )}

          {tailoredContent && (
            <button
              onClick={handleExport}
              disabled={state === 'generating'}
              className={clsx(styles.btn, styles.btnSecondary)}
            >
              <Download size={16} />
              {state === 'generating' ? 'Generating PDF...' : 'Export PDF'}
            </button>
          )}
        </section>
      </div>

      {state === 'done' && (
        <div className={styles.toast}>Resume exported successfully</div>
      )}
    </main>
  );
}
