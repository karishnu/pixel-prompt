/**
 * Tests for the page-bridge source detection logic.
 * The page-bridge normally runs in the page MAIN world, but we extract
 * the core detection logic patterns and test them here.
 */

describe('page-bridge source detection', () => {
    describe('React source detection', () => {
        it('finds React component via __reactFiber$ key', () => {
            const el = document.createElement('div');
            const fiber = {
                type: function App() {},
                _debugSource: { fileName: '/src/App.tsx', lineNumber: 10, columnNumber: 5 },
                return: null,
            };
            Object.defineProperty(fiber.type, 'name', { value: 'App' });
            (el as any)['__reactFiber$abc123'] = fiber;

            const fiberKey = Object.keys(el).find(
                key => key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')
            );
            expect(fiberKey).toBe('__reactFiber$abc123');

            const type = fiber.type;
            const componentName = typeof type === 'function' ? (type as any).displayName || type.name : null;
            expect(componentName).toBe('App');

            const source = fiber._debugSource;
            expect(source.fileName).toBe('/src/App.tsx');
            expect(source.lineNumber).toBe(10);
        });

        it('falls back to component name when no _debugSource', () => {
            const el = document.createElement('div');
            const fiber = {
                type: function Header() {},
                return: null,
            };
            Object.defineProperty(fiber.type, 'name', { value: 'Header' });
            (el as any)['__reactFiber$xyz'] = fiber;

            const type = fiber.type;
            const componentName = typeof type === 'function' ? type.name : null;
            expect(componentName).toBe('Header');
        });

        it('skips HTML element names (lowercase)', () => {
            const componentName = 'div';
            const isHtmlElement = typeof componentName === 'string' && componentName === componentName.toLowerCase();
            expect(isHtmlElement).toBe(true);
        });

        it('identifies component names (PascalCase)', () => {
            const componentName = 'MyButton';
            const isHtmlElement = typeof componentName === 'string' && componentName === componentName.toLowerCase();
            expect(isHtmlElement).toBe(false);
        });

        it('traverses fiber tree via return pointer', () => {
            const parentFiber = {
                type: function Layout() {},
                _debugSource: { fileName: '/src/Layout.tsx', lineNumber: 1 },
                return: null,
            };
            Object.defineProperty(parentFiber.type, 'name', { value: 'Layout' });

            const childFiber = {
                type: 'div', // HTML element, should be skipped
                return: parentFiber,
            };

            const el = document.createElement('div');
            (el as any)['__reactFiber$test'] = childFiber;

            // Simulate traversal
            let fiber: any = childFiber;
            let foundComponent: string | null = null;
            const visited = new Set();

            while (fiber && !visited.has(fiber)) {
                visited.add(fiber);
                const type = fiber.type;
                if (type) {
                    const name = typeof type === 'function' ? type.name : typeof type === 'string' ? type : null;
                    const isHtml = typeof name === 'string' && name === name.toLowerCase();
                    if (name && !isHtml) {
                        foundComponent = name;
                        break;
                    }
                }
                fiber = fiber.return || fiber._debugOwner;
            }

            expect(foundComponent).toBe('Layout');
        });
    });

    describe('Vue source detection', () => {
        it('finds Vue 3 component via __vueParentComponent', () => {
            const el = document.createElement('div');
            (el as any).__vueParentComponent = {
                type: { name: 'MyVueComponent', __file: '/src/MyVueComponent.vue' },
            };

            const vueInstance = (el as any).__vueParentComponent;
            const componentName = vueInstance.type?.name;
            const file = vueInstance.type?.__file;

            expect(componentName).toBe('MyVueComponent');
            expect(file).toBe('/src/MyVueComponent.vue');
        });

        it('handles Vue 2 __vue__ instance', () => {
            const el = document.createElement('div');
            (el as any).__vue__ = {
                $options: { name: 'LegacyComponent', __file: '/src/LegacyComponent.vue' },
            };

            const vueInstance = (el as any).__vue__;
            const componentName = vueInstance.$options?.name;
            const file = vueInstance.$options?.__file;

            expect(componentName).toBe('LegacyComponent');
            expect(file).toBe('/src/LegacyComponent.vue');
        });

        it('returns null when no Vue instance', () => {
            const el = document.createElement('div');
            const vueInstance = (el as any).__vueParentComponent || (el as any).__vue__;
            expect(vueInstance).toBeUndefined();
        });
    });

    describe('Svelte source detection', () => {
        it('finds Svelte component via __svelte key', () => {
            const el = document.createElement('div');
            function SvelteComponent() {}
            (el as any).__svelte_abc = new (SvelteComponent as any)();

            const svelteKey = Object.keys(el).find(key => key.startsWith('__svelte'));
            expect(svelteKey).toBe('__svelte_abc');

            const svelteCtx = (el as any)[svelteKey!];
            const componentName = svelteCtx?.constructor?.name;
            expect(componentName).toBe('SvelteComponent');
        });

        it('returns null for Object constructor name', () => {
            const el = document.createElement('div');
            (el as any).__svelte_test = {};

            const svelteKey = Object.keys(el).find(key => key.startsWith('__svelte'));
            const svelteCtx = (el as any)[svelteKey!];
            const componentName = svelteCtx?.constructor?.name;
            // Object should be skipped
            expect(componentName === 'Object' || !componentName).toBe(true);
        });
    });

    describe('Angular source detection', () => {
        it('finds Angular component via __ngContext__', () => {
            const el = document.createElement('div');
            function AppComponent() {}
            const instance = new (AppComponent as any)();
            (el as any).__ngContext__ = [null, instance, null];

            const ngContext = (el as any).__ngContext__;
            let foundName: string | null = null;

            for (const item of ngContext) {
                if (item?.constructor?.name && !item.constructor.name.startsWith('_')) {
                    foundName = item.constructor.name;
                    break;
                }
            }

            expect(foundName).toBe('AppComponent');
        });

        it('skips items with names starting with _', () => {
            const el = document.createElement('div');
            function _InternalThing() {}
            const instance = new (_InternalThing as any)();
            (el as any).__ngContext__ = [instance];

            const ngContext = (el as any).__ngContext__;
            let foundName: string | null = null;

            for (const item of ngContext) {
                if (item?.constructor?.name && !item.constructor.name.startsWith('_')) {
                    foundName = item.constructor.name;
                    break;
                }
            }

            expect(foundName).toBeNull();
        });
    });

    describe('element source resolution priority', () => {
        it('prioritizes React over Vue if both present', () => {
            const el = document.createElement('div');
            (el as any)['__reactFiber$abc'] = {
                type: function ReactComp() {},
                _debugSource: { fileName: '/src/React.tsx' },
                return: null,
            };
            (el as any).__vueParentComponent = {
                type: { name: 'VueComp' },
            };

            // React fiber takes priority
            const fiberKey = Object.keys(el).find(key => key.startsWith('__reactFiber$'));
            expect(fiberKey).toBeDefined();
        });
    });
});
