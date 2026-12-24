import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { StockProduct } from '../models/stock-info.model';

@Injectable({ providedIn: 'root' })
export class StockInfoRepository {

  getProducts(): Observable<StockProduct[]> {
    return of([]);
  }
}
