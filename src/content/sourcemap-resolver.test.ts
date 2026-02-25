/**
 * Tests for sourcemap-resolver internals.
 * 
 * Since many functions are module-private, we test the SourceMapResolver class
 * public API and re-implement key algorithm tests for VLQ decoding, mapping parsing, etc.
 */

// Mock chrome API
(global as any).chrome = {
    runtime: {
        getURL: jest.fn((path: string) => `chrome-extension://test-id/${path}`),
    },
};

// We need to import after setting up chrome mock
import { SourceMapResolver } from './sourcemap-resolver';

describe('SourceMapResolver', () => {
    let resolver: SourceMapResolver;

    beforeEach(() => {
        document.body.innerHTML = '';
        document.head.innerHTML = '';
        resolver = new SourceMapResolver();
        // Reset fetch mock
        (global as any).fetch = jest.fn();
    });

    afterEach(() => {
        document.body.innerHTML = '';
        document.head.innerHTML = '';
    });

    describe('resolveComponentToFile', () => {
        it('returns null when no modules are discovered', () => {
            expect(resolver.resolveComponentToFile('App')).toBeNull();
        });
    });

    describe('getLoadedSources', () => {
        it('returns empty array when no sourcemaps are loaded', () => {
            expect(resolver.getLoadedSources()).toEqual([]);
        });
    });

    describe('getSourceContent', () => {
        it('returns null when no sourcemaps are loaded', async () => {
            const content = await resolver.getSourceContent('src/App.tsx');
            expect(content).toBeNull();
        });
    });

    describe('resolveSource', () => {
        it('returns null when sourcemap cannot be fetched', async () => {
            (global as any).fetch = jest.fn().mockRejectedValue(new Error('Network error'));
            const result = await resolver.resolveSource('https://example.com/bundle.js.map', { line: 1, column: 0 });
            expect(result).toBeNull();
        });

        it('resolves source from a valid inline sourcemap', async () => {
            const sourceMap = {
                version: 3,
                sources: ['src/App.tsx'],
                sourcesContent: ['const App = () => <div>Hello</div>;'],
                names: [],
                mappings: 'AAAA',
            };
            const base64 = Buffer.from(JSON.stringify(sourceMap)).toString('base64');
            const dataUrl = `data:application/json;charset=utf-8;base64,${base64}`;

            const result = await resolver.resolveSource(dataUrl, { line: 1, column: 0 });
            expect(result).toBe('src/App.tsx');
        });

        it('returns null for empty mappings', async () => {
            const sourceMap = {
                version: 3,
                sources: ['src/Empty.tsx'],
                names: [],
                mappings: '',
            };
            const base64 = Buffer.from(JSON.stringify(sourceMap)).toString('base64');
            const dataUrl = `data:application/json;charset=utf-8;base64,${base64}`;

            const result = await resolver.resolveSource(dataUrl, { line: 1, column: 0 });
            expect(result).toBeNull();
        });

        it('caches parsed sourcemaps', async () => {
            const sourceMap = {
                version: 3,
                sources: ['src/Cached.tsx'],
                names: [],
                mappings: 'AAAA',
            };
            const base64 = Buffer.from(JSON.stringify(sourceMap)).toString('base64');
            const dataUrl = `data:application/json;charset=utf-8;base64,${base64}`;

            const result1 = await resolver.resolveSource(dataUrl, { line: 1, column: 0 });
            const result2 = await resolver.resolveSource(dataUrl, { line: 1, column: 0 });
            expect(result1).toBe(result2);
        });
    });

    describe('resolveElement', () => {
        it('returns null for a plain element with no framework bindings', async () => {
            // Mock fetch to return 404 for all script requests
            (global as any).fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 404,
            });

            const el = document.createElement('div');
            el.textContent = 'Hello';
            document.body.appendChild(el);

            const result = await resolver.resolveElement(el);
            expect(result).toBeNull();
        });
    });

    describe('fetchFileContent', () => {
        it('returns null when no sourcemaps are loaded and not in Vite dev mode', async () => {
            (global as any).fetch = jest.fn().mockResolvedValue({ ok: false });
            const content = await resolver.fetchFileContent('src/Unknown.tsx');
            expect(content).toBeNull();
        });
    });
});

describe('VLQ decoding algorithm', () => {
    // Re-implement the core VLQ decode algorithm for testing
    const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const BASE64_MAP = new Map(Array.from(BASE64_CHARS).map((char, index) => [char, index]));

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

    it('decodes 0 (A)', () => {
        const { decoded, nextIndex } = decodeVlq('A', 0);
        expect(decoded).toBe(0);
        expect(nextIndex).toBe(1);
    });

    it('decodes 1 (C)', () => {
        const { decoded } = decodeVlq('C', 0);
        expect(decoded).toBe(1);
    });

    it('decodes -1 (D)', () => {
        const { decoded } = decodeVlq('D', 0);
        expect(decoded).toBe(-1);
    });

    it('decodes larger positive value', () => {
        // 'gB' should decode to a larger number
        // g = 32 (continuation set, value 0), B = 1 -> (1 << 5) + 0 = 32, unsigned 32, signed 16
        const { decoded } = decodeVlq('gB', 0);
        expect(decoded).toBe(16);
    });

    it('starts decoding from the correct index', () => {
        const { decoded, nextIndex } = decodeVlq('xACx', 1);
        expect(decoded).toBe(0);
        expect(nextIndex).toBe(2);
    });
});

describe('Mapping parsing algorithm', () => {
    // Re-implement parseMappings for testing
    const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const BASE64_MAP = new Map(Array.from(BASE64_CHARS).map((char, index) => [char, index]));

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

    type MappingSegment = {
        generatedColumn: number;
        sourceIndex: number;
        sourceLine: number;
        sourceColumn: number;
    };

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

    it('parses empty mappings', () => {
        const result = parseMappings('');
        expect(result).toEqual([[]]);
    });

    it('parses single-line mapping AAAA', () => {
        const result = parseMappings('AAAA');
        expect(result.length).toBe(1);
        expect(result[0].length).toBe(1);
        expect(result[0][0]).toEqual({
            generatedColumn: 0,
            sourceIndex: 0,
            sourceLine: 0,
            sourceColumn: 0,
        });
    });

    it('handles semicolons as line separators', () => {
        const result = parseMappings('AAAA;AAAA');
        expect(result.length).toBe(2);
        expect(result[0].length).toBe(1);
        expect(result[1].length).toBe(1);
    });

    it('handles commas as segment separators', () => {
        const result = parseMappings('AAAA,CACA');
        expect(result.length).toBe(1);
        expect(result[0].length).toBe(2);
        expect(result[0][0].generatedColumn).toBe(0);
        expect(result[0][1].generatedColumn).toBe(1); // C = 1
    });

    it('handles empty lines (consecutive semicolons)', () => {
        const result = parseMappings('AAAA;;AAAA');
        expect(result.length).toBe(3);
        expect(result[0].length).toBe(1);
        expect(result[1].length).toBe(0); // empty line
        expect(result[2].length).toBe(1);
    });

    it('resets generatedColumn per line but accumulates other fields', () => {
        // First line: col=0, source=0, line=0, col=0
        // Second line: col=0 (reset), source=0+0=0, line=0+0=0, col=0+0=0
        const result = parseMappings('AAAA;AAAA');
        expect(result[0][0].generatedColumn).toBe(0);
        expect(result[1][0].generatedColumn).toBe(0); // reset per line
    });
});

describe('Source normalization', () => {
    // Re-implement normalizeSource for testing
    function normalizeSource(sourceRoot: string | undefined, source: string, _scriptUrl: string): string {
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

    it('strips webpack:// prefix', () => {
        expect(normalizeSource(undefined, 'webpack://my-app/src/index.js', '')).toBe('src/index.js');
    });

    it('strips leading ./', () => {
        expect(normalizeSource(undefined, './src/App.tsx', '')).toBe('src/App.tsx');
    });

    it('preserves node_modules path', () => {
        expect(normalizeSource(undefined, 'node_modules/react/index.js', '')).toBe('node_modules/react/index.js');
    });

    it('returns absolute paths as-is', () => {
        expect(normalizeSource(undefined, '/src/App.tsx', '')).toBe('/src/App.tsx');
    });

    it('resolves relative paths with sourceRoot', () => {
        const result = normalizeSource('http://localhost:3000/static/js/', 'src/App.tsx', '');
        expect(result).toBe('/static/js/src/App.tsx');
    });

    it('handles sourceRoot without trailing slash', () => {
        const result = normalizeSource('http://localhost:3000/static/js', 'src/App.tsx', '');
        expect(result).toBe('/static/js/src/App.tsx');
    });
});

describe('SourceMap URL extraction', () => {
    // Re-implement extractSourceMapUrl for testing
    function extractSourceMapUrl(scriptContent: string, scriptUrl: string): string | null {
        const match = scriptContent.match(/\/\/[#@]\s*sourceMappingURL=([^\s]+)/);
        if (!match) return null;

        const url = match[1];
        if (url.startsWith('data:')) return url;

        try {
            return new URL(url, scriptUrl).toString();
        } catch {
            return null;
        }
    }

    it('extracts sourceMappingURL with # prefix', () => {
        const content = 'var x = 1;\n//# sourceMappingURL=bundle.js.map';
        const result = extractSourceMapUrl(content, 'http://localhost/bundle.js');
        expect(result).toBe('http://localhost/bundle.js.map');
    });

    it('extracts sourceMappingURL with @ prefix', () => {
        const content = 'var x = 1;\n//@ sourceMappingURL=bundle.js.map';
        const result = extractSourceMapUrl(content, 'http://localhost/bundle.js');
        expect(result).toBe('http://localhost/bundle.js.map');
    });

    it('returns data URLs as-is', () => {
        const dataUrl = 'data:application/json;base64,eyJ2ZXJzaW9uIjozfQ==';
        const content = `var x = 1;\n//# sourceMappingURL=${dataUrl}`;
        const result = extractSourceMapUrl(content, 'http://localhost/bundle.js');
        expect(result).toBe(dataUrl);
    });

    it('returns null when no sourceMappingURL is found', () => {
        const content = 'var x = 1;\nconsole.log(x);';
        const result = extractSourceMapUrl(content, 'http://localhost/bundle.js');
        expect(result).toBeNull();
    });

    it('resolves relative URLs against script URL', () => {
        const content = '//# sourceMappingURL=../maps/bundle.js.map';
        const result = extractSourceMapUrl(content, 'http://localhost/js/bundle.js');
        expect(result).toBe('http://localhost/maps/bundle.js.map');
    });
});
