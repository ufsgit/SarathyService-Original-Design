import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { firstValueFrom } from 'rxjs';

export interface BrandConfig {
  brand_id: number;
  brand_name: string;
  brand_color: string;
  brand_status: number;
  brand_phone?: string;
}

@Injectable({
  providedIn: 'root'
})
export class BrandService {
  private readonly BASE_URL = environment.apiUrl;
  private readonly BRAND_CACHE_KEY = 'activeBrandConfig';
  
  // Reactive Signal representing the active brand config globally
  readonly activeBrand = signal<BrandConfig | null>(null);

  constructor(private http: HttpClient) {}

  /**
   * Loads the active brand configuration.
   * Uses localStorage cache for instant boot in new tabs, refreshing in background.
   */
  async loadBrandConfig(): Promise<void> {
    const cached = this.getCachedBrand();
    if (cached) {
      this.activeBrand.set(cached);
      this.applyBrandColors(cached.brand_color);
      return;
    }

    await this.fetchAndCacheBrand();
  }

  /**
   * Forces a fresh fetch from /api/brand/active and updates cache.
   */
  async refreshBrandConfig(): Promise<void> {
    await this.fetchAndCacheBrand();
  }

  private getCachedBrand(): BrandConfig | null {
    try {
      const raw = localStorage.getItem(this.BRAND_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private async fetchAndCacheBrand(): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.http.get<{ success: boolean; data: BrandConfig }>(`${this.BASE_URL}/brand/active`)
      );

      if (response && response.success && response.data) {
        const brand = response.data;
        brand.brand_color = (brand.brand_color || '').trim();
        
        this.activeBrand.set(brand);
        this.applyBrandColors(brand.brand_color);
        try {
          localStorage.setItem(this.BRAND_CACHE_KEY, JSON.stringify(brand));
        } catch {}
      } else if (!this.activeBrand()) {
        this.applyBrandColors('#f36f21'); // Fallback orange
      }
    } catch (error) {
      console.error('❌ Failed to fetch brand config:', error);
      if (!this.activeBrand()) {
        this.applyBrandColors('#f36f21'); // Fallback orange
      }
    }
  }

  /**
   * Returns current active brand state
   */
  getBrandConfig(): BrandConfig | null {
    return this.activeBrand();
  }

  /**
   * Applies the hex color to document element styles.
   */
  private applyBrandColors(hexColor: string): void {
    if (!hexColor) return;
    document.documentElement.style.setProperty('--brand-color', hexColor);
  }
}
