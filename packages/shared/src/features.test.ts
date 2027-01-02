import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_FLAG_DEFINITIONS,
  FEATURE_FLAG_KEYS,
  updateFeatureFlagsSchema,
} from './features.js';

describe('feature flag shared contracts', () => {
  it('exposes the three default-on flags with labels', () => {
    expect(FEATURE_FLAG_KEYS).toEqual(['tasks', 'auditLog', 'customBranding']);
    expect(DEFAULT_FEATURE_FLAGS).toEqual({
      tasks: true,
      auditLog: true,
      customBranding: true,
    });
    expect(FEATURE_FLAG_DEFINITIONS.map((flag) => flag.key)).toEqual([...FEATURE_FLAG_KEYS]);
    for (const flag of FEATURE_FLAG_DEFINITIONS) {
      expect(flag.label.length).toBeGreaterThan(0);
      expect(flag.description.length).toBeGreaterThan(0);
    }
  });

  it('accepts partial boolean updates and rejects empty, non-boolean, or extra fields', () => {
    expect(updateFeatureFlagsSchema.parse({ auditLog: false })).toEqual({ auditLog: false });
    expect(
      updateFeatureFlagsSchema.parse({ tasks: false, customBranding: true }),
    ).toEqual({ tasks: false, customBranding: true });

    expect(() => updateFeatureFlagsSchema.parse({})).toThrow();
    expect(() => updateFeatureFlagsSchema.parse({ tasks: 'false' })).toThrow();
    expect(() => updateFeatureFlagsSchema.parse({ tasks: 1 })).toThrow();
    expect(() => updateFeatureFlagsSchema.parse({ unknownFlag: true })).toThrow();
  });
});
