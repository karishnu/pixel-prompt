export function getBoundingRect(element: HTMLElement): DOMRect {
    return element.getBoundingClientRect();
}

export function createElement<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    textContent?: string
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    if (className) {
        element.className = className;
    }
    if (textContent !== undefined) {
        element.textContent = textContent;
    }
    return element;
}

export function removeElement(element: HTMLElement | null | undefined): void {
    if (element && element.parentElement) {
        element.parentElement.removeChild(element);
    }
}

export async function copyToClipboard(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
}

export function ensureStyle(id: string, cssText: string): void {
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = cssText;
    document.head.appendChild(style);
}

export function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

export function isElementFullyContained(childRect: DOMRect, selectionRect: DOMRect): boolean {
    return (
        childRect.left >= selectionRect.left &&
        childRect.top >= selectionRect.top &&
        childRect.right <= selectionRect.right &&
        childRect.bottom <= selectionRect.bottom
    );
}

export function deduplicateBySource(files: string[]): string[] {
    return Array.from(new Set(files));
}

export function truncateCopyBundle(bundle: string[], maxFiles: number, maxLines: number): { truncated: boolean; result: string[] } {
    let totalLines = 0;
    const truncatedBundle = [];

    for (const item of bundle) {
        const lines = item.split('\n').length;
        if (truncatedBundle.length < maxFiles && totalLines + lines <= maxLines) {
            truncatedBundle.push(item);
            totalLines += lines;
        } else {
            break;
        }
    }

    return {
        truncated: truncatedBundle.length < bundle.length,
        result: truncatedBundle,
    };
}