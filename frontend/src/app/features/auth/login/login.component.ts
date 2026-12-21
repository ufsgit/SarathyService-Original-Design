import { Component, OnInit, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { BrandService } from '../../../services/brand.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MatCardModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  username = '';  password = '';  hidePassword = true;  loading = false;
  brandName = '';
  brandLogo = '';

  constructor(
    private auth: AuthService, 
    private notify: NotificationService, 
    private router: Router,
    public brandService: BrandService
  ) {
    if (auth.isLoggedIn) {
      this.router.navigate([auth.isAdmin ? '/admin/dashboard' : '/staff/dashboard']);
    }
    effect(() => {
      this.applyBrandDisplay(this.brandService.activeBrand());
    });
  }

  private applyBrandDisplay(brand: any): void {
    const name = brand?.brand_name?.toUpperCase() || '';
    if (name.includes('KTM')) {
      this.brandLogo = '/assets/KtmLogo.png';
      this.brandName = 'KTM SERVICE';
    } else if (name.includes('BAJAJ')) {
      this.brandLogo = '/assets/BajajLogo.png';
      this.brandName = 'BAJAJ SERVICE';
    } else if (name) {
      this.brandLogo = '';
      this.brandName = name + ' SERVICE';
    }
  }

  ngOnInit(): void {
    this.applyBrandDisplay(this.brandService.getBrandConfig());
    void this.brandService.refreshBrandConfig();
  }

  onLogin() {
    if (!this.username || !this.password) { this.notify.error('Please enter username and password'); return; }
    this.loading = true;
    this.auth.login(this.username, this.password).subscribe({
      next: () => {
        this.notify.success('Login successful!');
        this.router.navigate([this.auth.isAdmin ? '/admin/dashboard' : '/staff/dashboard']);
      },
      error: (err) => { this.loading = false; this.notify.error(err.error?.message || 'Login failed'); }
    });
  }
}
