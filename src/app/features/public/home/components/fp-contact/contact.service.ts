import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, timeout } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import type { createContactForm } from './contact-form';

type Submission = ReturnType<ReturnType<typeof createContactForm>['getRawValue']>;

@Injectable({ providedIn: 'root' })
export class ContactService {
  private readonly http = inject(HttpClient);

  submit(value: Submission) {
    return this.http.post<void>(environment.apiUrl + '/public/contact', value, { observe: 'response' }).pipe(
      timeout(15000),
      map(response => {
        if (response.status !== 204) throw new Error('Unexpected contact response');
      }),
    );
  }
}
