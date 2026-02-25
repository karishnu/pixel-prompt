import { Overlay } from './overlay';
import { Popover } from './popover';
import { toastManager } from './toast';
import { copyToClipboard, isElementFullyContained } from '../shared/utils';
import { Message } from '../shared/types';
import { SourceMapResolver } from './sourcemap-resolver';

declare const chrome: any;

const MAX_FILES = 10;
const MAX_LINES = 2000;

class SelectMode {
    private overlay: Overlay;
    private popover: Popover;
    private isActive: boolean = false;
    private isLocked: boolean = false;
    private selectedElement: Element | null = null;
    private selectionRect: DOMRect | null = null;
    private isDragging: boolean = false;
    private dragStart: { x: number; y: number } | null = null;
    private sourceMapResolver = new SourceMapResolver();

    constructor() {
        this.overlay = new Overlay();
        this.popover = new Popover(this.handleCopy.bind(this), this.handleCancel.bind(this));
        this.init();
    }

    private init() {
        document.addEventListener('mousedown', this.onMouseDown.bind(this), true);
        document.addEventListener('mouseup', this.onMouseUp.bind(this), true);
        document.addEventListener('mousemove', this.onMouseMove.bind(this), true);
        document.addEventListener('keydown', this.onKeyDown.bind(this), true);
        chrome.runtime.onMessage.addListener((message: Message, _sender: any, sendResponse: (response: any) => void) => {
            if (message.type === 'ENTER_SELECT_MODE') {
                this.enterSelectMode();
                sendResponse({ status: 'ok' });
            }
            if (message.type === 'EXIT_SELECT_MODE' || message.type === 'CANCEL') {
                this.exitSelectMode();
                sendResponse({ status: 'ok' });
            }
            return true;
        });
    }

    private onMouseMove(event: MouseEvent) {
        if (!this.isActive || this.isLocked) return;
        if (this.isDragging && this.dragStart) {
            event.preventDefault();
            event.stopPropagation();
            const rect = this.getRectFromPoints(this.dragStart.x, this.dragStart.y, event.clientX, event.clientY);
            this.overlay.showDrag(rect);
            this.selectionRect = rect;
            return;
        }
    }

    private onMouseDown(event: MouseEvent) {
        if (!this.isActive || this.isLocked || event.button !== 0) return;
        
        // Allow clicks on popover elements
        const target = event.target as Element;
        if (target.closest('[data-ui-select="popover"]')) return;
        
        event.preventDefault();
        event.stopPropagation();
        
        this.isDragging = true;
        this.dragStart = { x: event.clientX, y: event.clientY };
        this.selectionRect = this.getRectFromPoints(event.clientX, event.clientY, event.clientX, event.clientY);
        this.overlay.showDrag(this.selectionRect);
    }

    private onMouseUp(event: MouseEvent) {
        if (!this.isActive || !this.isDragging) return;
        
        event.preventDefault();
        event.stopPropagation();

        const dragStart = this.dragStart;
        this.isDragging = false;
        this.dragStart = null;

        if (!dragStart) return;

        const rect = this.getRectFromPoints(dragStart.x, dragStart.y, event.clientX, event.clientY);
        const dragDistance = Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y);

        // Require minimum drag distance for selection
        if (dragDistance < 10) {
            this.overlay.clearSelection();
            return;
        }

        this.selectionRect = rect;
        // Find the element at center of selection for fallback
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        this.selectedElement = document.elementFromPoint(centerX, centerY);

        if (this.selectionRect) {
            this.overlay.lockSelection(this.selectionRect);
            this.isLocked = true;
            this.popover.show(this.selectionRect);
        }
    }

    private onKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            this.exitSelectMode();
        }
    }

    public enterSelectMode() {
        this.isActive = true;
        this.isLocked = false;
        this.selectedElement = null;
        this.selectionRect = null;
        this.isDragging = false;
        this.dragStart = null;
        this.overlay.activate();
        this.overlay.clearSelection();
        this.popover.hide();
        document.body.style.cursor = 'crosshair';
    }

    public exitSelectMode() {
        this.isActive = false;
        this.isLocked = false;
        this.selectedElement = null;
        this.selectionRect = null;
        this.isDragging = false;
        this.dragStart = null;
        this.overlay.deactivate();
        this.popover.hide();
        document.body.style.cursor = '';
    }

    private handleCancel() {
        this.exitSelectMode();
    }

    private async handleCopy(promptText: string): Promise<void> {
        if (!this.selectionRect || !this.selectedElement) return;
        const elements = this.collectContainedElements(this.selectionRect);
        const selectionElements = elements.length > 0 ? elements : [this.selectedElement];
        const htmlSnippet = this.buildHtmlSnippet(selectionElements);
        const { fileSections, fileCount, lineCount, truncated } = await this.buildFileSections(selectionElements);
        const { bundle, finalFileCount, finalLineCount } = this.buildMarkdownBundle(promptText, fileSections, fileCount, lineCount, truncated, htmlSnippet);

        await copyToClipboard(bundle);
        toastManager.showToast(finalFileCount, finalLineCount);
        this.exitSelectMode();
    }

    private buildHtmlSnippet(elements: Element[]): string {
        // Find top-level elements (those not contained by another element in the list)
        const topLevel = elements.filter((el) => {
            return !elements.some((other) => other !== el && other.contains(el));
        });
        return topLevel.map((el) => el.outerHTML).join('\n');
    }

    private collectContainedElements(selectionRect: DOMRect): Element[] {
        const allElements = Array.from(document.body.querySelectorAll('*'));
        return allElements.filter((element) => {
            if (this.isUiSelectElement(element)) return false;
            const rect = element.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return false;
            return isElementFullyContained(rect, selectionRect);
        });
    }

    private async buildFileSections(elements: Element[]): Promise<{
        fileSections: Array<{ sourceFile: string; content: string; lineCount: number }>;
        fileCount: number;
        lineCount: number;
        truncated: boolean;
    }> {
        console.log('Building file sections for elements:', elements);
        const fileMap = new Map<string, { snippets: string[]; sourceContent: string | null }>();

        const elementEntries = await Promise.all(
            elements.map(async (element) => {
                const sourceFile = await this.resolveSourceFile(element);
                return {
                    sourceFile,
                    snippet: element.outerHTML,
                };
            })
        );

        // Group elements by source file
        for (const { sourceFile, snippet } of elementEntries) {
            if (!fileMap.has(sourceFile)) {
                fileMap.set(sourceFile, { snippets: [], sourceContent: null });
            }
            fileMap.get(sourceFile)!.snippets.push(snippet);
        }

        // For each unique source file, try to fetch the actual source code
        await Promise.all(
            Array.from(fileMap.keys()).map(async (sourceFile) => {
                const entry = fileMap.get(sourceFile)!;
                const sourceContent = await this.sourceMapResolver.fetchFileContent(sourceFile);
                if (sourceContent) {
                    entry.sourceContent = sourceContent;
                }
            })
        );

        const fileSections = Array.from(fileMap.entries()).map(([sourceFile, { snippets, sourceContent }]) => {
            // Prefer the actual source code over outerHTML
            const content = sourceContent || snippets.join('\n\n');
            const lineCount = content.split('\n').length;
            return { sourceFile, content, lineCount };
        });

        let runningLines = 0;
        const truncatedSections: Array<{ sourceFile: string; content: string; lineCount: number }> = [];

        for (const section of fileSections) {
            if (truncatedSections.length >= MAX_FILES) break;
            if (runningLines + section.lineCount > MAX_LINES) break;
            truncatedSections.push(section);
            runningLines += section.lineCount;
        }

        const truncated = truncatedSections.length < fileSections.length;

        return {
            fileSections: truncatedSections,
            fileCount: fileSections.length,
            lineCount: runningLines,
            truncated,
        };
    }

    private buildMarkdownBundle(
        promptText: string,
        fileSections: Array<{ sourceFile: string; content: string }>,
        totalFiles: number,
        lineCount: number,
        truncated: boolean,
        htmlSnippet?: string
    ): { bundle: string; finalFileCount: number; finalLineCount: number } {
        const promptHeader = promptText ? promptText : 'No prompt provided.';
        const sections = fileSections.map((section) => this.formatSection(section.sourceFile, section.content));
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

    private formatSection(sourceFile: string, content: string): string {
        const lang = this.getLanguageFromFile(sourceFile);
        return `## ${sourceFile}\n\n\`\`\`${lang}\n${content}\n\`\`\``;
    }

    private getLanguageFromFile(filePath: string): string {
        const ext = filePath.split('.').pop()?.toLowerCase();
        const languageMap: Record<string, string> = {
            'tsx': 'tsx',
            'ts': 'typescript',
            'jsx': 'jsx',
            'js': 'javascript',
            'vue': 'vue',
            'svelte': 'svelte',
            'css': 'css',
            'scss': 'scss',
            'less': 'less',
            'json': 'json',
            'html': 'html',
            'py': 'python',
            'rb': 'ruby',
            'go': 'go',
            'rs': 'rust',
        };
        return (ext && languageMap[ext]) || 'html';
    }

    private async resolveSourceFile(element: Element): Promise<string> {
        // First try dataset attributes (direct source info)
        console.log('Resolving source file for element:', element.tagName, element.className || element.id || '');
        const dataset = (element as HTMLElement).dataset;
        const datasetKeys = Object.keys(dataset);
        console.log('Element dataset keys:', datasetKeys.length > 0 ? datasetKeys : '(empty)');
        const directSource = dataset?.sourceFile || dataset?.source || dataset?.componentSource;
        if (directSource) {
            console.log('Found direct source in dataset:', directSource);
            return directSource;
        }

        // Try framework-aware resolution (React, Vue, Svelte, Angular)
        const resolved = await this.sourceMapResolver.resolveElement(element);
        if (resolved) {
            console.log('Resolved source file using sourceMapResolver:', resolved.sourceFile);
            return resolved.sourceFile;
        }

        // Legacy: check for explicit sourcemap URL in dataset
        const generatedLine = this.parseNumber(dataset?.generatedLine || dataset?.genLine);
        const generatedColumn = this.parseNumber(dataset?.generatedColumn || dataset?.genColumn);
        const sourceMapUrl = dataset?.sourceMapUrl || dataset?.sourcemap || dataset?.sourceMap;

        if (generatedLine !== null && generatedColumn !== null && sourceMapUrl) {
            const absoluteMapUrl = new URL(sourceMapUrl, document.baseURI).toString();
            const source = await this.sourceMapResolver.resolveSource(absoluteMapUrl, {
                line: generatedLine,
                column: generatedColumn,
            });
            if (source) return source;
        }

        // For plain HTML pages, provide a meaningful identifier
        const pathname = document.location.pathname;
        const filename = pathname.split('/').pop() || 'index.html';
        console.log('Falling back to document location for element:', element.tagName, '→', filename);
        return filename;
    }

    private parseNumber(value: string | undefined): number | null {
        if (!value) return null;
        const parsed = Number(value);
        return Number.isNaN(parsed) ? null : parsed;
    }

    private getRectFromPoints(x1: number, y1: number, x2: number, y2: number): DOMRect {
        const left = Math.min(x1, x2);
        const top = Math.min(y1, y2);
        const right = Math.max(x1, x2);
        const bottom = Math.max(y1, y2);
        return new DOMRect(left, top, right - left, bottom - top);
    }

    private isUiSelectElement(element: Element): boolean {
        return Boolean((element as HTMLElement).dataset?.uiSelect);
    }
}

const selectMode = new SelectMode();
export { selectMode };