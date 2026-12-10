import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandAssetSlot } from './brand-asset-slot';
import { BRAND_ASSETS, type BrandAssetVariant } from './brand-assets';

const EXPECTED_DIMENSIONS: Record<BrandAssetVariant, [number, number]> = {
  header: [160, 56],
  login: [240, 84],
  compact: [32, 32],
  reduced: [120, 42],
  'institutional-lockup': [156, 48],
  'footer-clinica': [128, 48],
  'footer-cin': [140, 48],
  favicon: [32, 32],
};

const variants = Object.keys(EXPECTED_DIMENSIONS) as BrandAssetVariant[];

describe('BRAND_ASSETS registry', () => {
  it.each(variants)('defines the exact content dimensions for %s', (variant) => {
    const [width, height] = EXPECTED_DIMENSIONS[variant];
    expect(BRAND_ASSETS[variant].width).toBe(width);
    expect(BRAND_ASSETS[variant].height).toBe(height);
  });

  it('configures official sources for every variant except the favicon', () => {
    for (const variant of variants.filter((name) => name !== 'favicon')) {
      expect(BRAND_ASSETS[variant].src).toBeDefined();
    }
    expect(BRAND_ASSETS.favicon.src).toBeUndefined();
  });

  it('renders both theme images when a dark source exists', () => {
    const { container } = render(<BrandAssetSlot variant="footer-cin" />);
    const images = container.querySelectorAll('img');

    expect(images).toHaveLength(2);
    expect(images[0]).toHaveClass('dark:hidden');
    expect(images[1]).toHaveClass('hidden', 'dark:block');
    expect(images[1]).toHaveAttribute('src', BRAND_ASSETS['footer-cin'].darkSrc);
  });
});

describe('BrandAssetSlot', () => {
  it.each(variants)('reserves exactly the configured area for %s', (variant) => {
    const [width, height] = EXPECTED_DIMENSIONS[variant];
    render(<BrandAssetSlot variant={variant} />);

    const content = screen.getByTestId(`brand-slot-content-${variant}`);
    expect(content.style.width).toBe(`${width}px`);
    expect(content.style.height).toBe(`${height}px`);
    expect(content.style.minWidth).toBe(`${width}px`);
    expect(content.style.maxWidth).toBe(`${width}px`);
    expect(content.style.minHeight).toBe(`${height}px`);
    expect(content.style.maxHeight).toBe(`${height}px`);
    expect(content).toHaveClass('shrink-0');
  });

  it('applies the protection area outside the content area', () => {
    const { container } = render(<BrandAssetSlot variant="login" />);
    const slot = container.querySelector('[data-brand-slot="login"]') as HTMLElement;

    expect(slot.style.padding).toBe(`${BRAND_ASSETS.login.protection}px`);
    expect(slot).toContainElement(screen.getByTestId('brand-slot-content-login'));
  });

  it('renders an identified placeholder when no source is configured', () => {
    const { container } = render(<BrandAssetSlot variant="favicon" />);

    const placeholder = screen.getByRole('img', { name: 'Clínica Digital UFPE (marca provisória)' });
    expect(placeholder).toHaveAttribute('title', expect.stringContaining('32 × 32 px'));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-brand-slot]')).toHaveAttribute('data-state', 'placeholder');
  });

  it('uses a context specific alternative text when provided', () => {
    render(<BrandAssetSlot variant="favicon" alt="Ícone do site" />);
    expect(screen.getByRole('img', { name: 'Ícone do site (marca provisória)' })).toBeInTheDocument();
  });

  it('renders a configured image contained within the slot without distortion', () => {
    const { container } = render(<BrandAssetSlot variant="header" src="/brand/logo.svg" />);

    const image = screen.getByRole('img', { name: 'Clínica Digital UFPE' });
    expect(image.tagName).toBe('IMG');
    expect(image).toHaveAttribute('src', '/brand/logo.svg');
    expect(image).toHaveClass('object-contain', 'h-full', 'w-full');
    expect(container.querySelector('[data-brand-slot]')).toHaveAttribute('data-state', 'asset');
    expect(screen.queryByText(/Placeholder/)).not.toBeInTheDocument();
  });

  it('preserves the reserved area when switching from placeholder to image', () => {
    const { rerender } = render(<BrandAssetSlot variant="favicon" />);
    const before = screen.getByTestId('brand-slot-content-favicon');
    const beforeStyle = { width: before.style.width, height: before.style.height };

    rerender(<BrandAssetSlot variant="favicon" src="/brand/wide-logo.png" />);
    const after = screen.getByTestId('brand-slot-content-favicon');

    expect({ width: after.style.width, height: after.style.height }).toEqual(beforeStyle);
    expect(after.querySelector('img')).toHaveClass('object-contain');
  });
});
