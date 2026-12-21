import { Component, HostListener, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/services/auth.service';
import { InvoicePdfService } from '../../../pdf/invoice-pdf.service';
import { environment } from '../../../../environments/environment';
@Component({
  selector: 'app-previous-bills', standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './previous-bills.component.html',
  styleUrls: ['./previous-bills.component.css']
})
export class PreviousBillsComponent implements OnInit {
  bills = signal<any[]>([]);
  isLoading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);
  type = 'labour'; searchText = '';
  isSearchPending = false;
  isAdmin = false;
  Math = Math;

  currentPage = 1;
  pageSize = 10;
  totalItems = 0;
  totalPages = 0;

  showGatePassModal = false;
  selectedBillForPdf: any = null;

  constructor(
    public api: ApiService, 
    private notify: NotificationService, 
    private route: ActivatedRoute, 
    private router: Router, 
    private auth: AuthService,
    private invoicePdfService: InvoicePdfService
  ) {}

  ngOnInit() {
    this.isAdmin = this.router.url.includes('/admin/');
    this.type = this.route.snapshot.data['type'] || 'labour';
    this.fetchBills();
  }

  fetchBills(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const params: any = {
      page: this.currentPage,
      pageSize: this.pageSize,
      search: this.searchText
    };

    const user = this.auth.currentUser;
    if (user && user.role === 'staff' && user.branchId) {
      params['branchId'] = user.branchId;
    }

    const obs = this.type === 'labour'
      ? this.api.getPreviousLabourBills(params)
      : this.api.getPreviousInsuranceBills(params);

    obs.subscribe({
      next: (res: any) => {
        this.bills.set(res.data || []);
        this.totalItems = res.total || 0;
        this.totalPages = Math.ceil(this.totalItems / this.pageSize);
        this.isLoading.set(false);
      },
      error: () => {
        this.errorMessage.set('Failed to load bills. Please try again.');
        this.isLoading.set(false);
      }
    });
  }

  onPageChange(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.fetchBills();
  }

  onPageSizeChange(): void {
    this.currentPage = 1;
    this.fetchBills();
  }

  onSearch(): void {
    this.isSearchPending = false;
    this.currentPage = 1;
    this.fetchBills();
  }

  markPending(): void {
    this.isSearchPending = true;
  }

  getPageArray(): number[] {
    const total = this.totalPages;
    const current = this.currentPage;
    const pages: number[] = [];
    if (total <= 7) {
      for (let i = 1; i <= total; i++) pages.push(i);
    } else {
      if (current <= 4) {
        for (let i = 1; i <= 5; i++) pages.push(i);
        pages.push(-1); pages.push(total);
      } else if (current >= total - 3) {
        pages.push(1); pages.push(-1);
        for (let i = total - 4; i <= total; i++) pages.push(i);
      } else {
        pages.push(1); pages.push(-1);
        for (let i = current - 1; i <= current + 1; i++) pages.push(i);
        pages.push(-1); pages.push(total);
      }
    }
    return pages;
  }

  openPdf(bill: any): void {
    console.log("openPdf:", bill);
    if (!bill?.inv_id) return;

    if (this.type === 'labour') {
      this.selectedBillForPdf = bill;
      this.showGatePassModal = true;
      return;
    }

    this.generateBillPdf(bill, true);
  }

  confirmGatePassOption(includeGatePass: boolean): void {
    const bill = this.selectedBillForPdf;
    this.closeGatePassModal();
    if (!bill) return;
    this.generateBillPdf(bill, includeGatePass);
  }

  closeGatePassModal(): void {
    this.showGatePassModal = false;
    this.selectedBillForPdf = null;
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.showGatePassModal) {
      this.closeGatePassModal();
    }
  }

  private generateBillPdf(bill: any, includeGatePass: boolean): void {
    if (environment.newPDFInvoicePrint) {
      const pdfWindow = window.open('', '_blank');
      
      // Create the title: Jobcard No - Previous Bills(Type)
      const formattedType = this.type ? this.type.charAt(0).toUpperCase() + this.type.slice(1) : '';
      const tabName = `Previous Bills(${formattedType})`;
      const pdfTitle = `${bill.inv_job_card_no} - ${tabName}`;

      this.api.getInvoicePdfData(bill.inv_id).subscribe({
        next: (res: any) => {
          this.invoicePdfService.generateAndOpenPDF(res.invoice, res.items, pdfWindow, pdfTitle, includeGatePass);
        },
        error: (err) => {
          if (pdfWindow) pdfWindow.close();
          console.error(err);
          this.notify.error('Failed to fetch PDF data');
        }
      });
    } else {
      const filename = `${bill.inv_job_card_no} - previous bill ${this.type}`;
      const url = this.api.getInvoicePDFUrl(bill.inv_id, filename);
      const cb = Date.now();
      const pdfUrl = `${url}?cb=${cb}&gatePass=${includeGatePass ? '1' : '0'}`;
      window.open(pdfUrl, '_blank');
    }
  }
}
