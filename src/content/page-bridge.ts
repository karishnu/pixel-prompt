/**
 * Page Bridge Script - runs in the MAIN world to access React/Vue/etc internals
 * This script is injected into the page to access framework-specific properties
 * that are not visible from the isolated content script world.
 */

interface SourceInfo {
    sourceFile: string;
    sourceLine?: number;
    sourceColumn?: number;
    componentName?: string;
}

interface BridgeRequest {
    type: 'GET_ELEMENT_SOURCE';
    elementId: string;
}

interface BridgeResponse {
    type: 'ELEMENT_SOURCE_RESULT';
    elementId: string;
    source: SourceInfo | null;
}

// Generate a unique attribute name for marking elements
const ELEMENT_ID_ATTR = '__ui_select_id__';

function getReactSource(element: Element): SourceInfo | null {
    const fiberKey = Object.keys(element).find(
        key => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
    );
    
    if (!fiberKey) {
        console.log('[PageBridge] No React fiber on element');
        return null;
    }
    
    console.log('[PageBridge] Found React fiber key:', fiberKey);
    let fiber = (element as any)[fiberKey];
    const visited = new Set();
    
    while (fiber && !visited.has(fiber)) {
        visited.add(fiber);
        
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
                console.log('[PageBridge] Found component:', componentName);
                
                // Check for _debugSource (React dev mode)
                const source = fiber._debugSource || fiber._source;
                if (source?.fileName) {
                    console.log('[PageBridge] Found _debugSource:', source.fileName);
                    return {
                        sourceFile: source.fileName,
                        sourceLine: source.lineNumber,
                        sourceColumn: source.columnNumber,
                        componentName,
                    };
                }
                
                // React 19+ with certain configs
                if (type.__source?.fileName) {
                    console.log('[PageBridge] Found type.__source:', type.__source.fileName);
                    return {
                        sourceFile: type.__source.fileName,
                        sourceLine: type.__source.lineNumber,
                        sourceColumn: type.__source.columnNumber,
                        componentName,
                    };
                }
                
                // Return component name even without file location
                return {
                    sourceFile: `<${componentName}>`,
                    componentName,
                };
            }
        }
        
        fiber = fiber.return || fiber._debugOwner;
    }
    
    return null;
}

function getVueSource(element: Element): SourceInfo | null {
    const vueInstance = (element as any).__vueParentComponent || (element as any).__vue__;
    if (!vueInstance) return null;
    
    const componentName = vueInstance.type?.name || 
                          vueInstance.type?.__name || 
                          vueInstance.$options?.name ||
                          vueInstance.proxy?.$options?.name;
    
    if (componentName) {
        const file = vueInstance.type?.__file || vueInstance.$options?.__file;
        return {
            sourceFile: file || `<${componentName}.vue>`,
            componentName,
        };
    }
    
    return null;
}

function getSvelteSource(element: Element): SourceInfo | null {
    const svelteKey = Object.keys(element).find(key => key.startsWith('__svelte'));
    if (!svelteKey) return null;
    
    const svelteCtx = (element as any)[svelteKey];
    if (!svelteCtx) return null;
    
    const componentName = svelteCtx?.constructor?.name;
    if (componentName && componentName !== 'Object') {
        return {
            sourceFile: `<${componentName}.svelte>`,
            componentName,
        };
    }
    
    return null;
}

function getAngularSource(element: Element): SourceInfo | null {
    const ngContext = (element as any).__ngContext__;
    if (!ngContext) return null;
    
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

function getElementSource(element: Element): SourceInfo | null {
    console.log('[PageBridge] Getting source for element:', element.tagName);
    console.log('[PageBridge] Element keys starting with __:', Object.keys(element).filter(k => k.startsWith('__')));
    
    // Try React
    const reactSource = getReactSource(element);
    if (reactSource) return reactSource;
    
    // Try Vue
    const vueSource = getVueSource(element);
    if (vueSource) return vueSource;
    
    // Try Svelte
    const svelteSource = getSvelteSource(element);
    if (svelteSource) return svelteSource;
    
    // Try Angular
    const angularSource = getAngularSource(element);
    if (angularSource) return angularSource;
    
    return null;
}

// Listen for requests from content script
window.addEventListener('__ui_select_get_source__', ((event: CustomEvent<BridgeRequest>) => {
    const { elementId } = event.detail;
    console.log('[PageBridge] Received request for element:', elementId);
    
    // Find element by our marker attribute
    const element = document.querySelector(`[${ELEMENT_ID_ATTR}="${elementId}"]`);
    if (!element) {
        console.log('[PageBridge] Element not found');
        window.dispatchEvent(new CustomEvent<BridgeResponse>('__ui_select_source_result__', {
            detail: { type: 'ELEMENT_SOURCE_RESULT', elementId, source: null }
        }));
        return;
    }
    
    const source = getElementSource(element);
    console.log('[PageBridge] Source result:', source);
    
    window.dispatchEvent(new CustomEvent<BridgeResponse>('__ui_select_source_result__', {
        detail: { type: 'ELEMENT_SOURCE_RESULT', elementId, source }
    }));
}) as EventListener);

console.log('[PageBridge] Initialized and listening for requests');
