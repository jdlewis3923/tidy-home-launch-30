import { describe, it, expect } from 'vitest';
import { tidyEmailV2, tidyEmailShell, emailButton, refreshEmailAssets, PHOTO_BASE, EMAIL_ICON_BASE } from '../../supabase/functions/_shared/email-brand';
import { emailImageButton, EMAIL_ASSET_BASE } from '../../supabase/functions/_shared/email-v2-layout';
import { renderLifecycleEmail } from '../../supabase/functions/_shared/lifecycle-email';
import labels from '../../scripts/email-assets/labels.json';

const yellowCss = /(?:color|background(?:-color)?)\s*:\s*#(?:F5C400|F5C518|FBD24A|FFCC00|FCCC00)|bgcolor="#(?:F5C400|F5C518|FBD24A|FFCC00|FCCC00)"/i;

describe('member emails share the approved dark-mode-safe pieces', () => {
  it('matches a label with an arrow or different case to its image', () => {
    expect(emailImageButton('https://jointidy.co', 'Rate your visit &rarr;')).toContain(EMAIL_ASSET_BASE + 'btn-x-rate-your-visit.png');
    expect(emailImageButton('https://jointidy.co', 'Escribir una reseña')).toContain('btn-x-escribir-una-resena.png');
  });
  it('turns lists into a one-per-line checklist only in member emails', () => {
    const body = '<ul><li>Kitchen</li><li>Bathrooms</li></ul>';
    const member = tidyEmailShell({ member: true, heading: 'Your plan includes', bodyHtml: body });
    expect(member).toContain('data-tidy-checklist="1"');
    expect(member.match(new RegExp(EMAIL_ICON_BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 'check\\.png', 'g'))).toHaveLength(2);
    expect(member).not.toContain('<ul');
    expect(tidyEmailShell({ heading: 'Owner report', bodyHtml: body })).toContain('<ul>');
    const not = tidyEmailShell({ member: true, heading: 'Your plan includes', bodyHtml: '<ul data-list="not_included"><li style="list-style:none">Group</li><li>Laundry</li></ul>' });
    expect(not).toContain('&bull;');
    expect(not).not.toContain('check.png');
  });});
