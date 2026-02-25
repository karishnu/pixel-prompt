type SourceMapPayload = {
    version: number;
    file?: string;
    sourceRoot?: string;
    sources: string[];
    sourcesContent?: (string | null)[];
    names?: string[];
    mappings: string;
};

type MappingSegment = {
    generatedColumn: number;
    sourceIndex: number;
    sourceLine: number;
    sourceColumn: number;
};

type ParsedSourceMap = {
    sources: string[];
    sourcesContent?: (string | null)[];
    sourceRoot?: string;
    mappingsByLine: MappingSegment[][];
    scriptUrl: string;
};

type GeneratedLocation = {
    line: number;
    column: number;
};

export type ResolvedSource = {
    sourceFile: string;
    sourceLine?: number;
    sourceColumn?: number;
    sourceContent?: string;
    componentName?: string;
};

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_MAP = new Map(Array.from(BASE64_CHARS).map((char, index) => [char, index]));

const ELEMENT_ID_ATTR = '__ui_select_id__';
let elementIdCounter = 0;

// Inject the page bridge script into the MAIN world
function injectPageBridge(): void {
    if (document.getElementById('__ui_select_page_bridge__')) return;
    
    const script = document.createElement('script');
    script.id = '__ui_select_page_bridge__';
    script.src = chrome.runtime.getURL('content/page-bridge.js');
    script.type = 'module';
    (document.head || document.documentElement).appendChild(script);
    console.log('[SourceMapResolver] Injected page bridge script');
}

// Request source info from the page bridge (which runs in MAIN world)
async function requestSourceFromBridge(element: Element): Promise<ResolvedSource | null> {
    return new Promise((resolve) => {
        const elementId = `el_${++elementIdCounter}_${Date.now()}`;
        (element as HTMLElement).setAttribute(ELEMENT_ID_ATTR, elementId);
        
        const timeout = setTimeout(() => {
            console.log('[SourceMapResolver] Bridge request timed out');
            (element as HTMLElement).removeAttribute(ELEMENT_ID_ATTR);
            window.removeEventListener('__ui_select_source_result__', handler);
            resolve(null);
        }, 1000);
        
        const handler = ((event: CustomEvent) => {
            if (event.detail.elementId !== elementId) return;
            
            clearTimeout(timeout);
            (element as HTMLElement).removeAttribute(ELEMENT_ID_ATTR);
            window.removeEventListener('__ui_select_source_result__', handler);
            
            console.log('[SourceMapResolver] Received bridge response:', event.detail.source);
            resolve(event.detail.source);
        }) as EventListener;
        
        window.addEventListener('__ui_select_source_result__', handler);
        
        window.dispatchEvent(new CustomEvent('__ui_select_get_source__', {
            detail: { type: 'GET_ELEMENT_SOURCE', elementId }
        }));
    });
}

declare const chrome: any;

function decodeVlq(value: string, startIndex: number): { decoded: number; nextIndex: number } {
    let result = 0;
    let shift = 0;
    let index = startIndex;
    let continuation = true;

    while (continuation && index < value.length) {
        const char = value[index];
        const digit = BASE64_MAP.get(char) ?? 0;
        continuation = (digit & 32) === 32;
        const digitValue = digit & 31;
        result += digitValue << shift;
        shift += 5;
        index += 1;
    }

    const isNegative = (result & 1) === 1;
    const decoded = isNegative ? -(result >> 1) : result >> 1;
    return { decoded, nextIndex: index };
}

function parseMappings(mappings: string): MappingSegment[][] {
    const lines = mappings.split(';');
    const parsed: MappingSegment[][] = [];

    let previousGeneratedColumn = 0;
    let previousSourceIndex = 0;
    let previousSourceLine = 0;
    let previousSourceColumn = 0;

    lines.forEach((line) => {
        const segments: MappingSegment[] = [];
        let index = 0;
        previousGeneratedColumn = 0;

        while (index < line.length) {
            if (line[index] === ',') {
                index += 1;
                continue;
            }

            const generatedColumnResult = decodeVlq(line, index);
            previousGeneratedColumn += generatedColumnResult.decoded;
            index = generatedColumnResult.nextIndex;

            if (index >= line.length || line[index] === ',') {
                continue;
            }

            const sourceIndexResult = decodeVlq(line, index);
            previousSourceIndex += sourceIndexResult.decoded;
            index = sourceIndexResult.nextIndex;

            const sourceLineResult = decodeVlq(line, index);
            previousSourceLine += sourceLineResult.decoded;
            index = sourceLineResult.nextIndex;

            const sourceColumnResult = decodeVlq(line, index);
            previousSourceColumn += sourceColumnResult.decoded;
            index = sourceColumnResult.nextIndex;

            segments.push({
                generatedColumn: previousGeneratedColumn,
                sourceIndex: previousSourceIndex,
                sourceLine: previousSourceLine,
                sourceColumn: previousSourceColumn,
            });
        }

        parsed.push(segments);
    });

    return parsed;
}

async function fetchSourceMap(sourceMapUrl: string): Promise<SourceMapPayload | null> {
    try {
        if (sourceMapUrl.startsWith('data:')) {
            const base64Index = sourceMapUrl.indexOf('base64,');
            if (base64Index !== -1) {
                const base64Data = sourceMapUrl.slice(base64Index + 7);
                const json = atob(base64Data);
                return JSON.parse(json) as SourceMapPayload;
            }
            return null;
        }

        const response = await fetch(sourceMapUrl, { credentials: 'same-origin' });
        if (!response.ok) return null;
        return (await response.json()) as SourceMapPayload;
    } catch {
        return null;
    }
}

async function fetchScriptContent(scriptUrl: string): Promise<string | null> {
    try {
        const response = await fetch(scriptUrl, { credentials: 'same-origin' });
        if (!response.ok) return null;
        return await response.text();
    } catch {
        return null;
    }
}

function extractSourceMapUrl(scriptContent: string, scriptUrl: string): string | null {
    // Look for //# sourceMappingURL= comment
    const match = scriptContent.match(/\/\/[#@]\s*sourceMappingURL=([^\s]+)/);
    if (!match) return null;
    
    const url = match[1];
    if (url.startsWith('data:')) return url;
    
    // Resolve relative URL
    try {
        return new URL(url, scriptUrl).toString();
    } catch {
        return null;
    }
}

function normalizeSource(sourceRoot: string | undefined, source: string, scriptUrl: string): string {
    // Remove webpack:// or similar prefixes for cleaner display
    let cleaned = source
        .replace(/^webpack:\/\/[^/]*\//, '')
        .replace(/^\.\//g, '')
        .replace(/^node_modules\//, 'node_modules/');
    
    if (cleaned.startsWith('/')) {
        return cleaned;
    }
    
    if (sourceRoot) {
        try {
            return new URL(cleaned, sourceRoot.endsWith('/') ? sourceRoot : `${sourceRoot}/`).pathname;
        } catch {
            return cleaned;
        }
    }
    
    return cleaned;
}

export class SourceMapResolver {
    private mapCache = new Map<string, ParsedSourceMap | null>();
    private scriptMaps: ParsedSourceMap[] = [];
    private initialized = false;
    private isViteDev = false;
    private viteBaseUrl = '';
    // Maps component names (e.g. "App") to their source file paths (e.g. "src/App.tsx")
    private viteModuleSources = new Map<string, string>();

    public async initialize(): Promise<void> {
        if (this.initialized) return;
        this.initialized = true;
        
        // Inject page bridge for accessing React/Vue internals
        injectPageBridge();
        
        // Give the bridge a moment to initialize
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Also check for Vite's special script pattern
        const viteClient = document.querySelector('script[type="module"][src*="@vite"]');
        this.isViteDev = !!viteClient;
        console.log('[SourceMapResolver] Vite dev mode detected:', this.isViteDev);
        
        if (this.isViteDev) {
            // Determine Vite's base URL (e.g. http://localhost:5173)
            const viteClientSrc = viteClient?.getAttribute('src') || '';
            try {
                const url = new URL(viteClientSrc, document.baseURI);
                this.viteBaseUrl = url.origin;
            } catch {
                this.viteBaseUrl = document.location.origin;
            }
            console.log('[SourceMapResolver] Vite base URL:', this.viteBaseUrl);
            
            // Crawl imports starting from main entry
            await this.discoverViteModules();
        } else {
            // Non-Vite: discover scripts from DOM
            await this.discoverScriptSourceMaps();
        }
        
        console.log('[SourceMapResolver] Initialized with', this.scriptMaps.length, 'sourcemaps,', this.viteModuleSources.size, 'Vite modules');
    }

    private async discoverScriptSourceMaps(): Promise<void> {
        const scripts = Array.from(document.querySelectorAll('script[src]'));
        console.log('[SourceMapResolver] Found scripts with src:', scripts.length);
        
        await Promise.all(
            scripts.map(async (script) => {
                const src = script.getAttribute('src');
                if (!src) return;
                
                try {
                    const scriptUrl = new URL(src, document.baseURI).toString();
                    console.log('[SourceMapResolver] Loading sourcemap for script:', scriptUrl);
                    const parsedMap = await this.loadSourceMapForScript(scriptUrl);
                    if (parsedMap) {
                        console.log('[SourceMapResolver] Loaded sourcemap with sources:', parsedMap.sources);
                        this.scriptMaps.push(parsedMap);
                    } else {
                        console.log('[SourceMapResolver] No sourcemap found for:', scriptUrl);
                    }
                } catch (e) {
                    console.log('[SourceMapResolver] Error loading script:', src, e);
                }
            })
        );
    }

    /**
     * In Vite dev mode, each source file is served as a separate ESM module.
     * We crawl the import graph starting from the main entry to discover all modules
     * and map component names to their source file paths.
     */
    private async discoverViteModules(): Promise<void> {
        // Find the main entry script
        const mainScript = document.querySelector('script[type="module"][src*="/src/main"]');
        const mainSrc = mainScript?.getAttribute('src');
        if (!mainSrc) {
            console.log('[SourceMapResolver] No Vite main entry found');
            return;
        }
        
        const mainUrl = new URL(mainSrc, document.baseURI).toString();
        console.log('[SourceMapResolver] Crawling Vite modules from:', mainUrl);
        
        const visited = new Set<string>();
        await this.crawlViteModule(mainUrl, visited);
        
        console.log('[SourceMapResolver] Discovered Vite module sources:', Array.from(this.viteModuleSources.entries()));
    }

    private async crawlViteModule(moduleUrl: string, visited: Set<string>): Promise<void> {
        if (visited.has(moduleUrl)) return;
        visited.add(moduleUrl);
        
        // Skip node_modules, Vite internal modules, and non-src modules
        if (moduleUrl.includes('node_modules') || moduleUrl.includes('@vite') || moduleUrl.includes('?v=')) {
            return;
        }
        
        // Limit crawling depth
        if (visited.size > 50) return;
        
        try {
            const content = await fetchScriptContent(moduleUrl);
            if (!content) return;
            
            // Extract the source file path from the URL
            // e.g. http://localhost:5173/src/App.tsx -> src/App.tsx
            const urlObj = new URL(moduleUrl);
            let sourcePath = urlObj.pathname;
            // Remove leading slash
            if (sourcePath.startsWith('/')) {
                sourcePath = sourcePath.substring(1);
            }
            
            // Derive component name from filename
            // e.g. src/App.tsx -> App, src/components/Header.tsx -> Header
            const fileName = sourcePath.split('/').pop() || '';
            const componentName = fileName.replace(/\.(tsx?|jsx?|vue|svelte)(\?.*)?$/, '');
            
            if (componentName) {
                this.viteModuleSources.set(componentName, sourcePath);
                console.log('[SourceMapResolver] Mapped component:', componentName, '->', sourcePath);
            }
            
            // Also try to load the sourcemap for this module
            const parsedMap = await this.loadSourceMapForScript(moduleUrl);
            if (parsedMap) {
                this.scriptMaps.push(parsedMap);
            }
            
            // Find imports in the content to crawl further
            // Vite transforms imports to absolute paths like: import { App } from "/src/App.tsx"
            const importRegex = /\bimport\s+(?:.*?\s+from\s+)?["']([^"']+)["']/g;
            let match;
            while ((match = importRegex.exec(content)) !== null) {
                const importPath = match[1];
                // Skip non-relative and non-src imports
                if (importPath.startsWith('/src/') || importPath.startsWith('./') || importPath.startsWith('../')) {
                    const resolvedUrl = new URL(importPath, moduleUrl).toString();
                    await this.crawlViteModule(resolvedUrl, visited);
                }
            }
        } catch (e) {
            console.log('[SourceMapResolver] Error crawling module:', moduleUrl, e);
        }
    }

    /**
     * Resolve a component name to a source file, using Vite module discovery if available.
     */
    public resolveComponentToFile(componentName: string): string | null {
        // Direct match
        if (this.viteModuleSources.has(componentName)) {
            return this.viteModuleSources.get(componentName)!;
        }
        
        // Case-insensitive match
        for (const [name, path] of this.viteModuleSources) {
            if (name.toLowerCase() === componentName.toLowerCase()) {
                return path;
            }
        }
        
        return null;
    }

    /**
     * Fetch the original source content for a resolved source file path.
     * Tries: Vite dev server raw fetch, sourcemap sourcesContent, direct fetch.
     */
    public async fetchFileContent(sourceFile: string): Promise<string | null> {
        // 1. Try sourcemap sourcesContent first (works for bundled builds)
        const sourcemapContent = await this.getSourceContent(sourceFile);
        if (sourcemapContent) {
            console.log('[SourceMapResolver] Got source content from sourcemap for:', sourceFile);
            return sourcemapContent;
        }
        
        // 2. For Vite dev mode, fetch the raw source file from the dev server
        if (this.isViteDev && this.viteBaseUrl) {
            try {
                // Vite serves raw source files at their path with a ?raw or ?import query
                // But we can also get the original from the module URL
                const rawUrl = `${this.viteBaseUrl}/${sourceFile}?raw`;
                console.log('[SourceMapResolver] Fetching raw source from Vite:', rawUrl);
                const response = await fetch(rawUrl, { credentials: 'same-origin' });
                if (response.ok) {
                    const text = await response.text();
                    // Vite wraps ?raw in an export default, extract the content
                    const rawMatch = text.match(/export\s+default\s+"((?:[^"\\]|\\.)*)"/);
                    if (rawMatch) {
                        // Unescape the string
                        const unescaped = rawMatch[1]
                            .replace(/\\n/g, '\n')
                            .replace(/\\t/g, '\t')
                            .replace(/\\r/g, '\r')
                            .replace(/\\"/g, '"')
                            .replace(/\\\\/g, '\\');
                        console.log('[SourceMapResolver] Got raw content from Vite (?raw), length:', unescaped.length);
                        return unescaped;
                    }
                    // Maybe Vite returned it directly
                    if (!text.includes('import ') && !text.includes('export default')) {
                        console.log('[SourceMapResolver] Got direct raw content from Vite, length:', text.length);
                        return text;
                    }
                }
                
                // Fallback: fetch the transformed module and extract from inline sourcemap
                const moduleUrl = `${this.viteBaseUrl}/${sourceFile}`;
                console.log('[SourceMapResolver] Fetching module from Vite:', moduleUrl);
                const moduleContent = await fetchScriptContent(moduleUrl);
                if (moduleContent) {
                    const sourceMapUrl = extractSourceMapUrl(moduleContent, moduleUrl);
                    if (sourceMapUrl) {
                        const payload = await fetchSourceMap(sourceMapUrl);
                        if (payload?.sourcesContent?.[0]) {
                            console.log('[SourceMapResolver] Got content from Vite module sourcemap');
                            return payload.sourcesContent[0];
                        }
                    }
                }
            } catch (e) {
                console.log('[SourceMapResolver] Error fetching from Vite:', e);
            }
        }
        
        return null;
    }

    private async loadSourceMapForScript(scriptUrl: string): Promise<ParsedSourceMap | null> {
        if (this.mapCache.has(scriptUrl)) {
            return this.mapCache.get(scriptUrl) ?? null;
        }

        const scriptContent = await fetchScriptContent(scriptUrl);
        if (!scriptContent) {
            this.mapCache.set(scriptUrl, null);
            return null;
        }

        const sourceMapUrl = extractSourceMapUrl(scriptContent, scriptUrl);
        if (!sourceMapUrl) {
            this.mapCache.set(scriptUrl, null);
            return null;
        }

        const payload = await fetchSourceMap(sourceMapUrl);
        if (!payload) {
            this.mapCache.set(scriptUrl, null);
            return null;
        }

        const parsed: ParsedSourceMap = {
            sources: payload.sources,
            sourcesContent: payload.sourcesContent,
            sourceRoot: payload.sourceRoot,
            mappingsByLine: parseMappings(payload.mappings),
            scriptUrl,
        };

        this.mapCache.set(scriptUrl, parsed);
        return parsed;
    }

    public async resolveSource(sourceMapUrl: string, location: GeneratedLocation): Promise<string | null> {
        const parsedMap = await this.getParsedMap(sourceMapUrl);
        if (!parsedMap) return null;

        const lineIndex = Math.max(location.line - 1, 0);
        const segments = parsedMap.mappingsByLine[lineIndex];
        if (!segments || segments.length === 0) return null;

        let candidate: MappingSegment | null = null;
        for (const segment of segments) {
            if (segment.generatedColumn <= location.column) {
                candidate = segment;
            } else {
                break;
            }
        }

        if (!candidate) return null;
        const source = parsedMap.sources[candidate.sourceIndex];
        return normalizeSource(parsedMap.sourceRoot, source, parsedMap.scriptUrl);
    }

    public async resolveElement(element: Element): Promise<ResolvedSource | null> {
        await this.initialize();
        
        console.log('[SourceMapResolver] Resolving element:', element.tagName, element.className);
        
        // Use the page bridge to access React/Vue/Svelte/Angular internals
        // The bridge runs in the MAIN world and can see framework properties
        const bridgeSource = await requestSourceFromBridge(element);
        if (bridgeSource) {
            console.log('[SourceMapResolver] Got source from bridge:', bridgeSource);
            
            // If we got a component name but no real file, try to resolve it
            if (bridgeSource.sourceFile.startsWith('<') && bridgeSource.componentName) {
                // Try Vite module map first (fast, direct lookup)
                const viteFile = this.resolveComponentToFile(bridgeSource.componentName);
                if (viteFile) {
                    console.log('[SourceMapResolver] Matched component via Vite modules:', viteFile);
                    return {
                        sourceFile: viteFile,
                        componentName: bridgeSource.componentName,
                    };
                }
                
                // Try sourcemap source list
                const matchedSource = await this.findSourceByComponentName(bridgeSource.componentName);
                if (matchedSource) {
                    return {
                        ...matchedSource,
                        componentName: bridgeSource.componentName,
                    };
                }
            }
            
            return bridgeSource;
        }
        
        // Fallback: try to find source from any loaded sourcemap by component name patterns
        const inferredSource = await this.inferSourceFromElement(element);
        if (inferredSource) {
            console.log('[SourceMapResolver] Inferred source:', inferredSource);
            return inferredSource;
        }
        
        console.log('[SourceMapResolver] No source found for element. Loaded sourcemaps:', this.scriptMaps.length);
        
        return null;
    }

    private getReactComponentSource(element: Element): ResolvedSource | null {
        // React 16+ stores fiber on __reactFiber$ or __reactInternalInstance$
        const fiberKey = Object.keys(element).find(
            key => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
        );
        
        if (!fiberKey) {
            console.log('[SourceMapResolver] No React fiber key found on element');
            return null;
        }
        
        console.log('[SourceMapResolver] Found React fiber key:', fiberKey);
        let fiber = (element as any)[fiberKey];
        const visitedFibers = new Set();
        let foundComponentName: string | null = null;
        let foundSource: ResolvedSource | null = null;
        
        while (fiber && !visitedFibers.has(fiber)) {
            visitedFibers.add(fiber);
            
            // Get component name
            const type = fiber.type || fiber.elementType;
            if (type) {
                const componentName = typeof type === 'function' 
                    ? (type.displayName || type.name)
                    : typeof type === 'string' 
                        ? type 
                        : type?.displayName || type?.name;
                
                // Skip HTML element names
                const isHtmlElement = typeof componentName === 'string' && 
                    componentName === componentName.toLowerCase();
                
                if (componentName && !isHtmlElement) {
                    console.log('[SourceMapResolver] Found React component:', componentName);
                    foundComponentName = componentName;
                    
                    // Check for _debugSource (React dev mode with babel plugin)
                    const source = fiber._debugSource || fiber._source;
                    if (source?.fileName) {
                        console.log('[SourceMapResolver] Found _debugSource:', source.fileName);
                        return {
                            sourceFile: source.fileName,
                            sourceLine: source.lineNumber,
                            sourceColumn: source.columnNumber,
                            componentName,
                        };
                    }
                    
                    // React 19+ with Vite: check __source on the fiber's type
                    if (type.__source?.fileName) {
                        console.log('[SourceMapResolver] Found type.__source:', type.__source.fileName);
                        return {
                            sourceFile: type.__source.fileName,
                            sourceLine: type.__source.lineNumber,
                            sourceColumn: type.__source.columnNumber,
                            componentName,
                        };
                    }
                    
                    // Try to get source from sourcemaps using component name
                    if (!foundSource) {
                        foundSource = {
                            sourceFile: `<${componentName}>`,
                            componentName,
                        };
                    }
                }
            }
            
            fiber = fiber.return || fiber._debugOwner;
        }
        
        // If we found a component but no file, try to match against loaded sourcemaps
        if (foundComponentName && this.scriptMaps.length > 0) {
            for (const parsedMap of this.scriptMaps) {
                for (const source of parsedMap.sources) {
                    // Match component name to filename (e.g., "Header" matches "Header.tsx")
                    const sourceFileName = source.split('/').pop()?.replace(/\.(tsx?|jsx?)$/, '');
                    if (sourceFileName === foundComponentName) {
                        console.log('[SourceMapResolver] Matched component to sourcemap:', source);
                        return {
                            sourceFile: normalizeSource(parsedMap.sourceRoot, source, parsedMap.scriptUrl),
                            componentName: foundComponentName,
                        };
                    }
                }
            }
        }
        
        return foundSource;
    }

    private getVueComponentSource(element: Element): ResolvedSource | null {
        // Vue 3
        const vueInstance = (element as any).__vueParentComponent || (element as any).__vue__;
        if (!vueInstance) return null;
        
        const componentName = vueInstance.type?.name || 
                              vueInstance.type?.__name || 
                              vueInstance.$options?.name ||
                              vueInstance.proxy?.$options?.name;
        
        if (componentName) {
            // Vue devtools adds __file
            const file = vueInstance.type?.__file || vueInstance.$options?.__file;
            
            return {
                sourceFile: file || `<${componentName}.vue>`,
                componentName,
            };
        }
        
        return null;
    }

    private getSvelteComponentSource(element: Element): ResolvedSource | null {
        // Svelte stores component context
        const svelteKey = Object.keys(element).find(key => key.startsWith('__svelte'));
        if (!svelteKey) return null;
        
        const svelteCtx = (element as any)[svelteKey];
        if (!svelteCtx) return null;
        
        // Try to get component constructor name
        const componentName = svelteCtx?.constructor?.name;
        if (componentName && componentName !== 'Object') {
            return {
                sourceFile: `<${componentName}.svelte>`,
                componentName,
            };
        }
        
        return null;
    }

    private getAngularComponentSource(element: Element): ResolvedSource | null {
        // Angular uses ng-* attributes and __ngContext__
        const ngContext = (element as any).__ngContext__;
        if (!ngContext) return null;
        
        // Try to find component in context
        for (const item of ngContext) {
            if (item?.constructor?.name && !item.constructor.name.startsWith('_')) {
                const componentName = item.constructor.name;
                return {
                    sourceFile: `<${componentName}>`,
                    componentName,
                };
            }
        }
        
        return null;
    }

    private async inferSourceFromElement(element: Element): Promise<ResolvedSource | null> {
        // Look for class names or IDs that might match source file names
        const classNames = Array.from(element.classList);
        const id = element.id;
        
        // Common patterns: BEM naming, CSS modules hashes
        for (const className of classNames) {
            // CSS modules pattern: ComponentName_className__hash
            const cssModuleMatch = className.match(/^([A-Z][a-zA-Z0-9]+)_/);
            if (cssModuleMatch) {
                const componentName = cssModuleMatch[1];
                const matchedSource = await this.findSourceByComponentName(componentName);
                if (matchedSource) return matchedSource;
            }
            
            // styled-components pattern: sc-ComponentName
            const styledMatch = className.match(/^sc-([a-zA-Z]+)/);
            if (styledMatch) {
                const componentName = styledMatch[1];
                const matchedSource = await this.findSourceByComponentName(componentName);
                if (matchedSource) return matchedSource;
            }
        }
        
        // Check data attributes for component hints
        const dataset = (element as HTMLElement).dataset;
        const testId = dataset?.testid || dataset?.testId || dataset?.cy;
        if (testId) {
            const matchedSource = await this.findSourceByComponentName(testId);
            if (matchedSource) return matchedSource;
        }
        
        return null;
    }

    private async findSourceByComponentName(componentName: string): Promise<ResolvedSource | null> {
        const searchTerms = [
            componentName,
            componentName.toLowerCase(),
            `${componentName}.tsx`,
            `${componentName}.jsx`,
            `${componentName}.vue`,
            `${componentName}.svelte`,
            `${componentName}/index`,
        ];
        
        for (const parsedMap of this.scriptMaps) {
            for (const source of parsedMap.sources) {
                const normalizedSource = source.toLowerCase();
                for (const term of searchTerms) {
                    if (normalizedSource.includes(term.toLowerCase())) {
                        return {
                            sourceFile: normalizeSource(parsedMap.sourceRoot, source, parsedMap.scriptUrl),
                            componentName,
                        };
                    }
                }
            }
        }
        
        return null;
    }

    public getLoadedSources(): string[] {
        const sources: string[] = [];
        for (const parsedMap of this.scriptMaps) {
            for (const source of parsedMap.sources) {
                sources.push(normalizeSource(parsedMap.sourceRoot, source, parsedMap.scriptUrl));
            }
        }
        return sources;
    }

    public async getSourceContent(sourceFile: string): Promise<string | null> {
        for (const parsedMap of this.scriptMaps) {
            const index = parsedMap.sources.findIndex(s => 
                normalizeSource(parsedMap.sourceRoot, s, parsedMap.scriptUrl) === sourceFile
            );
            if (index !== -1 && parsedMap.sourcesContent?.[index]) {
                return parsedMap.sourcesContent[index];
            }
        }
        return null;
    }

    private async getParsedMap(sourceMapUrl: string): Promise<ParsedSourceMap | null> {
        if (this.mapCache.has(sourceMapUrl)) {
            return this.mapCache.get(sourceMapUrl) ?? null;
        }

        const payload = await fetchSourceMap(sourceMapUrl);
        if (!payload) return null;

        const parsed: ParsedSourceMap = {
            sources: payload.sources,
            sourcesContent: payload.sourcesContent,
            sourceRoot: payload.sourceRoot,
            mappingsByLine: parseMappings(payload.mappings),
            scriptUrl: sourceMapUrl,
        };

        this.mapCache.set(sourceMapUrl, parsed);
        return parsed;
    }
}