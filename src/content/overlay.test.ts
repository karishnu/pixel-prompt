import { Overlay } from './overlay';

describe('Overlay', () => {
    let overlay: Overlay;

    beforeEach(() => {
        document.body.innerHTML = '';
        document.head.innerHTML = '';
        overlay = new Overlay();
    });

    afterEach(() => {
        overlay.deactivate();
        document.body.innerHTML = '';
        document.head.innerHTML = '';
    });

    describe('activate', () => {
        it('creates a backdrop element', () => {
            overlay.activate();
            const backdrop = document.querySelector('.ui-select-backdrop');
            expect(backdrop).not.toBeNull();
            expect(backdrop?.tagName).toBe('DIV');
        });

        it('creates a selection box element', () => {
            overlay.activate();
            const box = document.querySelector('.ui-select-selection-box');
            expect(box).not.toBeNull();
            expect((box as HTMLElement).style.display).toBe('none');
        });

        it('creates an instructions element', () => {
            overlay.activate();
            const instructions = document.querySelector('.ui-select-instructions');
            expect(instructions).not.toBeNull();
            expect(instructions?.textContent).toContain('Click and drag');
            expect(instructions?.textContent).toContain('Esc');
        });

        it('adds overlay style to the document head', () => {
            overlay.activate();
            const style = document.getElementById('ui-select-overlay-style');
            expect(style).not.toBeNull();
            expect(style?.tagName).toBe('STYLE');
        });

        it('marks overlay elements with data-ui-select attribute', () => {
            overlay.activate();
            const overlayElements = document.querySelectorAll('[data-ui-select="overlay"]');
            expect(overlayElements.length).toBeGreaterThanOrEqual(2); // backdrop + selection box + instructions
        });

        it('does not create duplicate elements when called twice', () => {
            overlay.activate();
            overlay.activate();
            const backdrops = document.querySelectorAll('.ui-select-backdrop');
            expect(backdrops.length).toBe(1);
        });
    });

    describe('deactivate', () => {
        it('removes all overlay elements', () => {
            overlay.activate();
            expect(document.querySelectorAll('[data-ui-select="overlay"]').length).toBeGreaterThan(0);
            overlay.deactivate();
            expect(document.querySelectorAll('[data-ui-select="overlay"]').length).toBe(0);
        });

        it('is safe to call when not activated', () => {
            expect(() => overlay.deactivate()).not.toThrow();
        });
    });

    describe('getBackdrop', () => {
        it('returns the backdrop element after activation', () => {
            overlay.activate();
            const backdrop = overlay.getBackdrop();
            expect(backdrop).not.toBeNull();
            expect(backdrop?.className).toBe('ui-select-backdrop');
        });

        it('returns null before activation', () => {
            expect(overlay.getBackdrop()).toBeNull();
        });

        it('returns null after deactivation', () => {
            overlay.activate();
            overlay.deactivate();
            expect(overlay.getBackdrop()).toBeNull();
        });
    });

    describe('showDrag', () => {
        it('displays the selection box with correct position', () => {
            overlay.activate();
            const rect = new DOMRect(10, 20, 100, 50);
            overlay.showDrag(rect);

            const box = document.querySelector('.ui-select-selection-box') as HTMLElement;
            expect(box.style.display).toBe('block');
            expect(box.style.left).toBe('10px');
            expect(box.style.top).toBe('20px');
            expect(box.style.width).toBe('100px');
            expect(box.style.height).toBe('50px');
        });

        it('adds dragging class and removes locked class', () => {
            overlay.activate();
            const rect = new DOMRect(10, 20, 100, 50);
            overlay.showDrag(rect);

            const box = document.querySelector('.ui-select-selection-box') as HTMLElement;
            expect(box.classList.contains('dragging')).toBe(true);
            expect(box.classList.contains('locked')).toBe(false);
        });

        it('does nothing if not activated', () => {
            expect(() => overlay.showDrag(new DOMRect(0, 0, 10, 10))).not.toThrow();
        });
    });

    describe('lockSelection', () => {
        it('removes dragging class and adds locked class', () => {
            overlay.activate();
            const rect = new DOMRect(10, 20, 100, 50);
            overlay.showDrag(rect);
            overlay.lockSelection(rect);

            const box = document.querySelector('.ui-select-selection-box') as HTMLElement;
            expect(box.classList.contains('locked')).toBe(true);
            expect(box.classList.contains('dragging')).toBe(false);
        });

        it('makes backdrop transparent and non-interactive', () => {
            overlay.activate();
            const rect = new DOMRect(10, 20, 100, 50);
            overlay.lockSelection(rect);

            const backdrop = overlay.getBackdrop() as HTMLElement;
            expect(backdrop.style.background).toBe('transparent');
            expect(backdrop.style.pointerEvents).toBe('none');
        });

        it('removes instructions element', () => {
            overlay.activate();
            expect(document.querySelector('.ui-select-instructions')).not.toBeNull();
            overlay.lockSelection(new DOMRect(10, 20, 100, 50));
            expect(document.querySelector('.ui-select-instructions')).toBeNull();
        });

        it('does nothing if not activated', () => {
            expect(() => overlay.lockSelection(new DOMRect(0, 0, 10, 10))).not.toThrow();
        });
    });

    describe('clearSelection', () => {
        it('hides the selection box', () => {
            overlay.activate();
            overlay.showDrag(new DOMRect(10, 20, 100, 50));
            overlay.clearSelection();

            const box = document.querySelector('.ui-select-selection-box') as HTMLElement;
            expect(box.style.display).toBe('none');
        });

        it('removes dragging and locked classes', () => {
            overlay.activate();
            overlay.showDrag(new DOMRect(10, 20, 100, 50));
            overlay.clearSelection();

            const box = document.querySelector('.ui-select-selection-box') as HTMLElement;
            expect(box.classList.contains('dragging')).toBe(false);
            expect(box.classList.contains('locked')).toBe(false);
        });

        it('does nothing if not activated', () => {
            expect(() => overlay.clearSelection()).not.toThrow();
        });
    });

    describe('highlight', () => {
        it('exists and does not throw', () => {
            overlay.activate();
            const el = document.createElement('div');
            expect(() => overlay.highlight(el)).not.toThrow();
        });
    });
});
