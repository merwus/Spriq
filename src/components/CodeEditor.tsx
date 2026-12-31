import { useEffect, useRef } from 'react';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { color as oneDarkColors, oneDarkHighlightStyle, oneDarkTheme } from '@codemirror/theme-one-dark';
const accessibleDarkHighlight = HighlightStyle.define(oneDarkHighlightStyle.specs.map(spec=>spec.color===oneDarkColors.stone?{...spec,color:'#a2b3bf'}:spec));
import { EditorView, keymap, lineNumbers } from '@codemirror/view';

interface CodeEditorProps {
  value: string;
  lang: string;
  minHeight?: number;
  onChange: (next: string) => void;
  onRun?: () => void;
}

async function loadLanguageExtension(lang: string): Promise<Extension> {
  const key = lang.toLowerCase();
  if (key.includes('python') || key === 'py') {
    const mod = await import('@codemirror/lang-python');
    return mod.python();
  }
  if (key.includes('sql')) {
    const mod = await import('@codemirror/lang-sql');
    return mod.sql();
  }
  if (key.includes('go')) {
    const mod = await import('@codemirror/lang-go');
    return mod.go();
  }
  if (key.includes('rust') || key === 'rs') {
    const mod = await import('@codemirror/lang-rust');
    return mod.rust();
  }
  if (key.includes('cpp') || key.includes('c++')) {
    const mod = await import('@codemirror/lang-cpp');
    return mod.cpp();
  }
  if (key.includes('java') && !key.includes('script')) {
    const mod = await import('@codemirror/lang-java');
    return mod.java();
  }
  const mod = await import('@codemirror/lang-javascript');
  return mod.javascript({
    typescript: key.includes('typescript') || key === 'ts' || key === 'tsx',
    jsx: true,
  });
}

export function CodeEditor({
  value,
  lang,
  minHeight = 220,
  onChange,
  onRun,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartmentRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  const valueRef = useRef(value);
  useEffect(() => { onChangeRef.current = onChange; onRunRef.current = onRun; valueRef.current = value; }, [onChange, onRun, value]);

  useEffect(() => {
    if (!hostRef.current) return;

    const runShortcut = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          onRunRef.current?.();
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: valueRef.current,
      extensions: [
        lineNumbers(),
        EditorView.contentAttributes.of({ 'aria-label': 'Редактор кода', 'aria-multiline': 'true', 'aria-description': 'Esc, затем Tab для перехода к следующим элементам.' }),
        history(),
        bracketMatching(),
        indentOnInput(),
        langCompartmentRef.current.of([]),
        oneDarkTheme,
        syntaxHighlighting(accessibleDarkHighlight),
        runShortcut,
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.theme({
          '&': {
            fontSize: '14px',
            backgroundColor: '#131b20',
            minHeight: `${minHeight}px`,
          },
          '.cm-scroller': {
            fontFamily: 'var(--font-mono)',
            lineHeight: '1.6',
          },
          '.cm-gutters': {
            backgroundColor: '#1b262d',
            color: '#aabac2',
            borderRight: '1px solid #324049',
          },
          '.cm-content': {
            padding: '10px 0',
          },
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [minHeight]);

  // Ленивая подгрузка грамматики только для выбранного языка
  useEffect(() => {
    let active = true;
    void loadLanguageExtension(lang).then((ext) => {
      const view = viewRef.current;
      if (active && view) {
        view.dispatch({
          effects: langCompartmentRef.current.reconfigure(ext),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [lang, minHeight]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return <div className="learning-code-editor"><div ref={hostRef} className="learning-code-editor-host"/><div className="code-editor-keyboard">{onRun?'Ctrl/⌘ + Enter — проверка · ':''}Esc, затем Tab — выход из редактора</div></div>;
}
