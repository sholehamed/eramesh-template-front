import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { AvatarUploadComponent } from '../../../shared/components/avatar-upload/avatar-upload.component';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { ProductConfigurationService } from '../../../shared/services/product-configuration.service';
import { WorkspaceWebsiteComponent } from './workspace-website.component';
import { WebsiteEditor, WorkspaceWebsiteService } from './workspace-website.service';

@Component({ selector: 'app-page-header', template: '' })
class StubHeader {}
@Component({ selector: 'app-avatar-upload', template: '' })
class StubAvatar {
  presentation = input(''); label = input(''); selfPreview = input<unknown>(); selfVersion = input<string>();
  externalBusy = input(false); size = input(0);
}

describe('WorkspaceWebsiteComponent publication UX', () => {
  const draft = { title: 'Draft title', description: 'Draft text' };
  const published = { title: 'Public title', description: 'Public text' };
  const initial: WebsiteEditor = { tenantId: 'tenant', version: 'AQAAAAAAAAA=', draft, published };
  const assets = { logoVersion: 'logo-version', faviconVersion: null };
  function setup(site = initial, readFails = false) {
    const read = vi.fn(() => readFails ? throwError(() => ({ status: 503 })) : of(site));
    const change = vi.fn(() => of({ ...site, published: draft }));
    const changeBrand = vi.fn(() => of({ logoVersion: null, faviconVersion: null }));
    let decision = new Subject<boolean>();
    const open = vi.fn(() => { decision = new Subject<boolean>(); return { afterClosed: () => decision }; });
    TestBed.configureTestingModule({ providers: [provideRouter([]),
      { provide: MatDialog, useValue: { open } },
      { provide: WorkspaceWebsiteService, useValue: { read, readBrand: () => of(assets), change, changeBrand } },
      { provide: ProductConfigurationService, useValue: { applyTenantBrand: vi.fn() } },
    ] }).overrideComponent(WorkspaceWebsiteComponent, {
      remove: { imports: [AvatarUploadComponent, PageHeaderComponent] },
      add: { imports: [StubAvatar, StubHeader] },
    });
    const fixture = TestBed.createComponent(WorkspaceWebsiteComponent);
    fixture.detectChanges();
    return { fixture, page: fixture.componentInstance, read, change, changeBrand, open,
      answer: (value: boolean) => { decision.next(value); decision.complete(); } };
  }
  it('distinguishes the published snapshot from the current draft preview', () => {
    const { fixture, page } = setup();
    expect(page.hasUnpublishedDraft()).toBe(true);
    expect(fixture.nativeElement.querySelector('.preview-panel').textContent).toContain('Draft title');
    page.previewMode.set('published');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.preview-panel').textContent).toContain('Public title');
    expect(fixture.nativeElement.querySelector('.preview-panel').textContent).not.toContain('Draft title');
  });
  it('reorders or hides optional sections without losing text and marks the form dirty', async () => {
    const content = { title: 'Site', description: '', about: 'Private about', contactPhone: '02112345678' };
    const { fixture, page, change } = setup({ ...initial, draft: content, published: content });
    fixture.nativeElement.querySelector('button[aria-label="انتقال به بالا: راه‌های ارتباطی"]').click();
    await fixture.whenStable();
    expect(page.form.controls.sections.value).toEqual(['contact', 'about']);
    fixture.detectChanges();
    const sections = () => Array.from(fixture.nativeElement.querySelectorAll('.preview-panel .site-section'))
      .map(node => (node as HTMLElement).getAttribute('aria-label'));
    expect(sections()).toEqual(['راه‌های ارتباطی', 'درباره ما']);
    const aboutRow = Array.from(fixture.nativeElement.querySelectorAll('.section-row')).find(node => (node as HTMLElement).textContent?.includes('درباره ما')) as HTMLElement;
    (Array.from(aboutRow.querySelectorAll('button')).find(button => button.textContent?.includes('مخفی کردن')) as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(sections()).toEqual(['راه‌های ارتباطی']);
    expect(page.form.dirty).toBe(true);
    expect(page.previewContent()).toMatchObject({ sections: ['contact'], about: 'Private about' });
    page.change('save');
    expect(change).toHaveBeenCalledWith(expect.anything(), 'save',
      expect.objectContaining({ sections: ['contact'], about: 'Private about' }));
  });

  it('detects a saved composition change separately from content text', () => {
    const { page } = setup({ ...initial, draft: { ...draft, sections: ['contact', 'about'] },
      published: { ...draft, sections: ['about', 'contact'] } });
    expect(page.hasUnpublishedDraft()).toBe(true);
  });

  it('requires confirmation and does not publish on cancel or duplicate confirmation', () => {
    const { page, open, answer, change } = setup();
    page.confirmPublication('publish');
    page.confirmPublication('publish');
    expect(open).toHaveBeenCalledTimes(1);
    expect(change).not.toHaveBeenCalled();
    answer(false);
    expect(change).not.toHaveBeenCalled();
    page.confirmPublication('publish');
    answer(true);
    expect(change).toHaveBeenCalledWith(initial, 'publish', null);
    expect(page.hasUnpublishedDraft()).toBe(false);
    page.confirmPublication('publish');
    expect(open).toHaveBeenCalledTimes(2);
  });
  it('does not publish an unsaved form and confirms removal before deleting a brand asset', () => {
    const { page, open, answer, change, changeBrand } = setup();
    page.form.markAsDirty();
    page.confirmPublication('publish');
    expect(open).not.toHaveBeenCalled();
    expect(change).not.toHaveBeenCalled();
    page.confirmRemoval('logo');
    answer(false);
    expect(changeBrand).not.toHaveBeenCalled();
    page.confirmRemoval('logo');
    answer(true);
    expect(changeBrand).toHaveBeenCalledWith('logo', 'logo-version', null);
  });
  it('keeps publication status uncertain after a failed mutation and prevents retry with a stale version', () => {
    const { page, change, open, answer } = setup();
    change.mockReturnValueOnce(throwError(() => ({ status: 409 })));
    page.confirmPublication('unpublish');
    answer(true);
    expect(page.blocked()).toBe(true);
    expect(page.publicationStatus()).toContain('نیاز به بررسی مجدد');
    page.confirmPublication('unpublish');
    expect(open).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledTimes(1);
  });
  it('retries the initial read without issuing a mutation', () => {
    const { page, read, change } = setup(initial, true);
    expect(page.error()).toBeTruthy();
    read.mockReturnValueOnce(of(initial));
    page.load();
    expect(page.editor()).toEqual(initial);
    expect(page.error()).toBe('');
    expect(change).not.toHaveBeenCalled();
  });
});
