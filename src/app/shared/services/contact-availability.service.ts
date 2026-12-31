import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ContactAvailabilityService {
  readonly available = toSignal(inject(HttpClient).get<unknown>(
    environment.apiUrl + '/public/contact/available'
  ).pipe(
    timeout(5000),
    map(result => result === true),
    catchError(() => of(false)),
  ), { initialValue: null });
}
