import { ToastManager } from './toast';

describe('ToastManager', () => {
    let toastManager: ToastManager;

    beforeEach(() => {
        document.body.innerHTML = '';
        document.head.innerHTML = '';
        jest.useFakeTimers();
        toastManager = new ToastManager();
    });

    afterEach(() => {
        document.body.innerHTML = '';
        document.head.innerHTML = '';
        jest.useRealTimers();
    });

    it('creates a toast element on construction', () => {
        const toast = document.querySelector('.ui-select-toast');
        expect(toast).not.toBeNull();
        expect(toast?.tagName).toBe('DIV');
    });

    it('marks the toast with data-ui-select attribute', () => {
        const toast = document.querySelector('[data-ui-select="toast"]');
        expect(toast).not.toBeNull();
    });

    it('injects the toast style', () => {
        const style = document.getElementById('ui-select-toast-style');
        expect(style).not.toBeNull();
    });

    describe('showToast', () => {
        it('sets the correct message text', () => {
            toastManager.showToast(3, 150);
            const toast = document.querySelector('.ui-select-toast') as HTMLElement;
            expect(toast.textContent).toBe('Copied (3 files, 150 lines)');
        });

        it('adds the show class', () => {
            toastManager.showToast(1, 42);
            const toast = document.querySelector('.ui-select-toast') as HTMLElement;
            expect(toast.classList.contains('show')).toBe(true);
        });

        it('auto-dismisses after 2 seconds', () => {
            toastManager.showToast(1, 10);
            const toast = document.querySelector('.ui-select-toast') as HTMLElement;
            expect(toast.classList.contains('show')).toBe(true);

            jest.advanceTimersByTime(2000);
            expect(toast.classList.contains('show')).toBe(false);
        });

        it('resets the timer when called again before dismiss', () => {
            toastManager.showToast(1, 10);
            jest.advanceTimersByTime(1500);

            // Call again before the first dismiss
            toastManager.showToast(2, 20);
            const toast = document.querySelector('.ui-select-toast') as HTMLElement;
            expect(toast.textContent).toBe('Copied (2 files, 20 lines)');
            expect(toast.classList.contains('show')).toBe(true);

            // Original timer would have fired at 2000ms, but we reset
            jest.advanceTimersByTime(1500);
            expect(toast.classList.contains('show')).toBe(true);

            // New timer fires at 2000ms after second call
            jest.advanceTimersByTime(500);
            expect(toast.classList.contains('show')).toBe(false);
        });

        it('handles zero values', () => {
            toastManager.showToast(0, 0);
            const toast = document.querySelector('.ui-select-toast') as HTMLElement;
            expect(toast.textContent).toBe('Copied (0 files, 0 lines)');
        });
    });
});
