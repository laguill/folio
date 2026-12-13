import { useEffect, useRef, useState } from "react";
import { isDesktop, loadPage, savePage, watchEnabled } from "./folio";
import { Paper } from "./paper";

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paperRef = useRef<Paper | null>(null);
  const [status, setStatus] = useState("Blank page. Draw with the stylus.");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const paper = new Paper(canvas);
    paperRef.current = paper;
    void watchEnabled().then((enabled) => {
      if (enabled) setStatus("Watch mode: each stroke is printed and saved.");
    });
    return () => {
      paper.destroy();
      paperRef.current = null;
    };
  }, []);

  async function save() {
    if (!paperRef.current) return;
    try {
      setStatus(`Saved ${await savePage(paperRef.current.toPage())}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function open() {
    if (!paperRef.current) return;
    try {
      const page = await loadPage();
      if (!page) {
        setStatus("No saved page yet.");
        return;
      }
      paperRef.current.setPage(page);
      setStatus(`Opened ${page.strokes.length} stroke(s).`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <main className="app">
      <header className="bar">
        <p className="eyebrow">Folio</p>
        <div className="actions">
          <button type="button" onClick={open} disabled={!isDesktop}>
            Open
          </button>
          <button type="button" onClick={save} disabled={!isDesktop}>
            Save
          </button>
        </div>
      </header>
      <canvas ref={canvasRef} className="paper" aria-label="Ink page" />
      <p className="status" role="status">
        {isDesktop ? status : "Saving and reopening need the desktop app."}
      </p>
    </main>
  );
}
