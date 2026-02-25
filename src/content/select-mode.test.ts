/**
 * Tests for select-mode internal logic.
 * Since SelectMode auto-instantiates and registers event listeners,
 * we test the key algorithms and logic patterns it uses.
 */

// Mock chrome API before importing anything
(global as any).chrome = {
    runtime: {
        onMessage: {
            addListener: jest.fn(),
        },
        getURL: jest.fn((path: string) => `chrome-extension://test-id/${path}`),
    },
};

describe('SelectMode algorithms', () => {
    describe('getRectFromPoints', () => {
        // Re-implement the private method for testing
        function getRectFromPoints(x1: number, y1: number, x2: number, y2: number): DOMRect {
            const left = Math.min(x1, x2);
            const top = Math.min(y1, y2);
            const right = Math.max(x1, x2);
            const bottom = Math.max(y1, y2);
            return new DOMRect(left, top, right - left, bottom - top);
        }

        it('creates rect from top-left to bottom-right drag', () => {
            const rect = getRectFromPoints(10, 20, 100, 80);
            expect(rect.left).toBe(10);
            expect(rect.top).toBe(20);
            expect(rect.width).toBe(90);
            expect(rect.height).toBe(60);
        });

        it('creates rect from bottom-right to top-left drag', () => {
            const rect = getRectFromPoints(100, 80, 10, 20);
            expect(rect.left).toBe(10);
            expect(rect.top).toBe(20);
            expect(rect.width).toBe(90);
            expect(rect.height).toBe(60);
        });

        it('creates rect from top-right to bottom-left drag', () => {
            const rect = getRectFromPoints(100, 20, 10, 80);
            expect(rect.left).toBe(10);
            expect(rect.top).toBe(20);
            expect(rect.width).toBe(90);
            expect(rect.height).toBe(60);
        });

        it('creates zero-size rect when start equals end', () => {
            const rect = getRectFromPoints(50, 50, 50, 50);
            expect(rect.width).toBe(0);
            expect(rect.height).toBe(0);
        });
    });

    describe('isUiSelectElement', () => {
        function isUiSelectElement(element: Element): boolean {
            return Boolean((element as HTMLElement).dataset?.uiSelect);
        }

        it('returns true for elements with data-ui-select attribute', () => {
            const el = document.createElement('div');
            el.dataset.uiSelect = 'overlay';
            expect(isUiSelectElement(el)).toBe(true);
        });

        it('returns false for elements without data-ui-select', () => {
            const el = document.createElement('div');
            expect(isUiSelectElement(el)).toBe(false);
        });

        it('returns true for any truthy data-ui-select value', () => {
            const el = document.createElement('div');
            el.dataset.uiSelect = 'popover';
            expect(isUiSelectElement(el)).toBe(true);
        });
    });

    describe('parseNumber', () => {
        function parseNumber(value: string | undefined): number | null {
            if (!value) return null;
            const parsed = Number(value);
            return Number.isNaN(parsed) ? null : parsed;
        }

        it('parses valid integers', () => {
            expect(parseNumber('42')).toBe(42);
        });

        it('parses valid decimals', () => {
            expect(parseNumber('3.14')).toBe(3.14);
        });

        it('returns null for undefined', () => {
            expect(parseNumber(undefined)).toBeNull();
        });

        it('returns null for empty string', () => {
            expect(parseNumber('')).toBeNull();
        });

        it('returns null for NaN strings', () => {
            expect(parseNumber('abc')).toBeNull();
        });

        it('parses zero', () => {
            expect(parseNumber('0')).toBe(0);
        });

        it('parses negative numbers', () => {
            expect(parseNumber('-5')).toBe(-5);
        });
    });

    describe('getLanguageFromFile', () => {
        function getLanguageFromFile(filePath: string): string {
            const ext = filePath.split('.').pop()?.toLowerCase();
            const languageMap: Record<string, string> = {
                tsx: 'tsx',
                ts: 'typescript',
                jsx: 'jsx',
                js: 'javascript',
                vue: 'vue',
                svelte: 'svelte',
                css: 'css',
                scss: 'scss',
                less: 'less',
                json: 'json',
                html: 'html',
                py: 'python',
                rb: 'ruby',
                go: 'go',
                rs: 'rust',
            };
            return (ext && languageMap[ext]) || 'html';
        }

        it('maps .tsx to tsx', () => {
            expect(getLanguageFromFile('src/App.tsx')).toBe('tsx');
        });

        it('maps .ts to typescript', () => {
            expect(getLanguageFromFile('src/utils.ts')).toBe('typescript');
        });

        it('maps .jsx to jsx', () => {
            expect(getLanguageFromFile('src/App.jsx')).toBe('jsx');
        });

        it('maps .js to javascript', () => {
            expect(getLanguageFromFile('src/index.js')).toBe('javascript');
        });

        it('maps .vue to vue', () => {
            expect(getLanguageFromFile('src/Component.vue')).toBe('vue');
        });

        it('maps .svelte to svelte', () => {
            expect(getLanguageFromFile('src/App.svelte')).toBe('svelte');
        });

        it('maps .css to css', () => {
            expect(getLanguageFromFile('styles.css')).toBe('css');
        });

        it('maps .scss to scss', () => {
            expect(getLanguageFromFile('styles.scss')).toBe('scss');
        });

        it('maps .py to python', () => {
            expect(getLanguageFromFile('app.py')).toBe('python');
        });

        it('maps .go to go', () => {
            expect(getLanguageFromFile('main.go')).toBe('go');
        });

        it('maps .rs to rust', () => {
            expect(getLanguageFromFile('main.rs')).toBe('rust');
        });

        it('falls back to html for unknown extensions', () => {
            expect(getLanguageFromFile('file.xyz')).toBe('html');
        });

        it('handles uppercase extensions', () => {
            expect(getLanguageFromFile('FILE.TSX')).toBe('tsx');
        });

        it('handles deeply nested paths', () => {
            expect(getLanguageFromFile('a/b/c/d/Component.vue')).toBe('vue');
        });
    });

    describe('formatSection', () => {
        function getLanguageFromFile(filePath: string): string {
            const ext = filePath.split('.').pop()?.toLowerCase();
            const languageMap: Record<string, string> = {
                tsx: 'tsx',
                ts: 'typescript',
                jsx: 'jsx',
                js: 'javascript',
                vue: 'vue',
                css: 'css',
                html: 'html',
            };
            return (ext && languageMap[ext]) || 'html';
        }

        function formatSection(sourceFile: string, content: string): string {
            const lang = getLanguageFromFile(sourceFile);
            return `## ${sourceFile}\n\n\`\`\`${lang}\n${content}\n\`\`\``;
        }

        it('formats a TSX section correctly', () => {
            const result = formatSection('src/App.tsx', 'const App = () => <div/>;');
            expect(result).toBe('## src/App.tsx\n\n```tsx\nconst App = () => <div/>;\n```');
        });

        it('formats a CSS section correctly', () => {
            const result = formatSection('styles.css', '.body { color: red; }');
            expect(result).toBe('## styles.css\n\n```css\n.body { color: red; }\n```');
        });
    });

    describe('buildMarkdownBundle', () => {
        function buildMarkdownBundle(
            promptText: string,
            fileSections: Array<{ sourceFile: string; content: string }>,
            totalFiles: number,
            lineCount: number,
            truncated: boolean,
            htmlSnippet?: string
        ): { bundle: string; finalFileCount: number; finalLineCount: number } {
            const MAX_LINES = 2000;
            const promptHeader = promptText ? promptText : 'No prompt provided.';
            const sections = fileSections.map(
                (s) => `## ${s.sourceFile}\n\n\`\`\`html\n${s.content}\n\`\`\``
            );
            let bundle = `# Prompt\n${promptHeader}\n\n${sections.join('\n\n')}`;

            if (htmlSnippet) {
                bundle += `\n\n## HTML Snippet\n\n\`\`\`html\n${htmlSnippet}\n\`\`\``;
            }

            if (truncated) {
                bundle += `\n\n> Truncated to ${fileSections.length} of ${totalFiles} files or ${MAX_LINES} lines.`;
            }

            return {
                bundle,
                finalFileCount: fileSections.length,
                finalLineCount: lineCount,
            };
        }

        it('includes prompt text in the bundle', () => {
            const result = buildMarkdownBundle('Fix this layout', [], 0, 0, false);
            expect(result.bundle).toContain('Fix this layout');
        });

        it('uses default text when prompt is empty', () => {
            const result = buildMarkdownBundle('', [], 0, 0, false);
            expect(result.bundle).toContain('No prompt provided.');
        });

        it('includes file sections', () => {
            const sections = [
                { sourceFile: 'src/App.tsx', content: 'const x = 1;' },
                { sourceFile: 'src/index.ts', content: 'import x;' },
            ];
            const result = buildMarkdownBundle('Test', sections, 2, 10, false);
            expect(result.bundle).toContain('## src/App.tsx');
            expect(result.bundle).toContain('## src/index.ts');
            expect(result.finalFileCount).toBe(2);
        });

        it('adds truncation notice when truncated', () => {
            const sections = [{ sourceFile: 'a.tsx', content: 'x' }];
            const result = buildMarkdownBundle('Test', sections, 5, 100, true);
            expect(result.bundle).toContain('Truncated to 1 of 5 files');
        });

        it('does not add truncation notice when not truncated', () => {
            const sections = [{ sourceFile: 'a.tsx', content: 'x' }];
            const result = buildMarkdownBundle('Test', sections, 1, 10, false);
            expect(result.bundle).not.toContain('Truncated');
        });

        it('includes HTML snippet section when provided', () => {
            const sections = [{ sourceFile: 'src/App.tsx', content: 'const x = 1;' }];
            const htmlSnippet = '<div class="card"><h3>Title</h3></div>';
            const result = buildMarkdownBundle('Test', sections, 1, 1, false, htmlSnippet);
            expect(result.bundle).toContain('## HTML Snippet');
            expect(result.bundle).toContain('```html\n<div class="card"><h3>Title</h3></div>\n```');
        });

        it('does not include HTML snippet section when not provided', () => {
            const sections = [{ sourceFile: 'src/App.tsx', content: 'const x = 1;' }];
            const result = buildMarkdownBundle('Test', sections, 1, 1, false);
            expect(result.bundle).not.toContain('## HTML Snippet');
        });

        it('does not include HTML snippet section when empty string', () => {
            const sections = [{ sourceFile: 'src/App.tsx', content: 'const x = 1;' }];
            const result = buildMarkdownBundle('Test', sections, 1, 1, false, '');
            expect(result.bundle).not.toContain('## HTML Snippet');
        });

        it('places HTML snippet before truncation notice', () => {
            const sections = [{ sourceFile: 'a.tsx', content: 'x' }];
            const htmlSnippet = '<div>Hello</div>';
            const result = buildMarkdownBundle('Test', sections, 5, 100, true, htmlSnippet);
            const snippetIndex = result.bundle.indexOf('## HTML Snippet');
            const truncatedIndex = result.bundle.indexOf('Truncated');
            expect(snippetIndex).toBeLessThan(truncatedIndex);
        });
    });

    describe('drag distance calculation', () => {
        it('calculates drag distance correctly', () => {
            const distance = Math.hypot(100 - 10, 80 - 20);
            expect(distance).toBeCloseTo(108.167, 2);
        });

        it('returns 0 for no movement', () => {
            const distance = Math.hypot(0, 0);
            expect(distance).toBe(0);
        });

        it('minimum drag threshold is 10px', () => {
            const MIN_DRAG = 10;
            expect(Math.hypot(5, 5)).toBeLessThan(MIN_DRAG);
            expect(Math.hypot(8, 8)).toBeGreaterThan(MIN_DRAG);
        });
    });

    describe('collectContainedElements filtering', () => {
        it('filters out zero-size elements', () => {
            const elements = [
                { getBoundingClientRect: () => ({ width: 0, height: 0 }) },
                { getBoundingClientRect: () => ({ width: 100, height: 50 }) },
            ];

            const filtered = elements.filter((el) => {
                const rect = el.getBoundingClientRect();
                return rect.width !== 0 && rect.height !== 0;
            });

            expect(filtered.length).toBe(1);
        });
    });

    describe('buildHtmlSnippet', () => {
        // Re-implement the private method for testing
        function buildHtmlSnippet(elements: Element[]): string {
            const topLevel = elements.filter((el) => {
                return !elements.some((other) => other !== el && other.contains(el));
            });
            return topLevel.map((el) => el.outerHTML).join('\n');
        }

        it('returns outerHTML of a single element', () => {
            const div = document.createElement('div');
            div.className = 'card';
            div.innerHTML = '<h3>Title</h3>';
            const result = buildHtmlSnippet([div]);
            expect(result).toBe('<div class="card"><h3>Title</h3></div>');
        });

        it('returns outerHTML of multiple top-level elements joined by newline', () => {
            const div1 = document.createElement('div');
            div1.textContent = 'First';
            const div2 = document.createElement('div');
            div2.textContent = 'Second';
            const result = buildHtmlSnippet([div1, div2]);
            expect(result).toBe('<div>First</div>\n<div>Second</div>');
        });

        it('filters out child elements that are contained by a parent in the list', () => {
            const parent = document.createElement('div');
            parent.className = 'parent';
            const child = document.createElement('span');
            child.textContent = 'child';
            parent.appendChild(child);

            const result = buildHtmlSnippet([parent, child]);
            // Only the parent should appear since child is contained by parent
            expect(result).toBe('<div class="parent"><span>child</span></div>');
        });

        it('returns empty string for empty element list', () => {
            const result = buildHtmlSnippet([]);
            expect(result).toBe('');
        });

        it('handles deeply nested elements correctly', () => {
            const grandparent = document.createElement('div');
            grandparent.className = 'gp';
            const parent = document.createElement('div');
            parent.className = 'p';
            const child = document.createElement('span');
            child.textContent = 'leaf';
            parent.appendChild(child);
            grandparent.appendChild(parent);

            const result = buildHtmlSnippet([grandparent, parent, child]);
            expect(result).toBe('<div class="gp"><div class="p"><span>leaf</span></div></div>');
        });

        it('keeps sibling elements that are not contained by each other', () => {
            const container = document.createElement('div');
            const sibling1 = document.createElement('article');
            sibling1.textContent = 'A';
            const sibling2 = document.createElement('article');
            sibling2.textContent = 'B';
            container.appendChild(sibling1);
            container.appendChild(sibling2);

            // Only siblings in the list, not the container
            const result = buildHtmlSnippet([sibling1, sibling2]);
            expect(result).toBe('<article>A</article>\n<article>B</article>');
        });
    });
});
