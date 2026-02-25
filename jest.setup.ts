/**
 * Jest setup file - provides polyfills for jsdom missing APIs
 */

// DOMRect is not available in jsdom, so we polyfill it
if (typeof globalThis.DOMRect === 'undefined') {
    (globalThis as any).DOMRect = class DOMRect {
        x: number;
        y: number;
        width: number;
        height: number;
        top: number;
        right: number;
        bottom: number;
        left: number;

        constructor(x = 0, y = 0, width = 0, height = 0) {
            this.x = x;
            this.y = y;
            this.width = width;
            this.height = height;
            this.top = y;
            this.right = x + width;
            this.bottom = y + height;
            this.left = x;
        }

        toJSON() {
            return {
                x: this.x,
                y: this.y,
                width: this.width,
                height: this.height,
                top: this.top,
                right: this.right,
                bottom: this.bottom,
                left: this.left,
            };
        }

        static fromRect(rect?: { x?: number; y?: number; width?: number; height?: number }) {
            return new DOMRect(rect?.x ?? 0, rect?.y ?? 0, rect?.width ?? 0, rect?.height ?? 0);
        }
    };
}
