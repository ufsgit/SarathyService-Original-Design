import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { ApiService } from '../../../core/services/api.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/services/auth.service';
import { AddCustomerModalComponent } from '../../../shared/components/add-customer-modal/add-customer-modal.component';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { InvoicePdfService } from '../../../pdf/invoice-pdf.service';
import { environment } from '../../../../environments/environment';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { ViewChildren, QueryList } from '@angular/core';

@Component({
  selector: 'app-labour-invoice', standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, AddCustomerModalComponent, SearchableSelectComponent, MatDatepickerModule],
  templateUrl: './labour-invoice.component.html',
  styleUrls: ['./labour-invoice.component.css']
})
export class LabourInvoiceComponent implements OnInit {
  form: any = { inv_discount: 0, inv_type: 'Cash', inv_total: 0, inv_no: '' };
  items: any[] = [this.newItem()];
  branches: any[] = []; mechanics: any[] = []; advisors: any[] = []; labourNames: any[] = [];
  editMode = false; invoiceId: number | null = null;
  isFromPreviousBills = false; isFromReadyBills = false; isFinalizing = false;
  showAddCustomerModal = false;
  pendingRegNo = '';
  isLoading = false;
  isSubmitting = false;
  display_inv_no = '';
  jobCardExistsError = false;

  // Searchable Select Options
  branchOptions: string[] = [];
  advisorOptions: string[] = [];
  mechanicOptions: string[] = [];
  repairTypeOptions: string[] = [
    'First free service', 'Second free service', 'Third free service',
    'Paid service', 'AMC service', 'Accidental Repair',
    'Other Repairs(within warranty)', 'Other Repairs(outside warranty)'
  ];

  // Selected Labels for Searchable Select
  selectedBranchLabel = '';
  selectedAdvisorLabel = '';
  selectedMechanicLabel = '';

  labourCodeOptions: string[] = [];
  jobTypeOptions: string[] = ['Paid Service', 'Expense', 'Free Service'];

  @ViewChildren(SearchableSelectComponent) searchableSelects!: QueryList<SearchableSelectComponent>;

  formatLabourCode = (option: string) => {
    return option ? option.split(' - ')[0] : option;
  };

  constructor(private api: ApiService, private notify: NotificationService, private router: Router, public auth: AuthService, private route: ActivatedRoute, private titleService: Title, private invoicePdfService: InvoicePdfService) { }

  ngOnInit() {
    this.api.getBranches().subscribe(d => {
      this.branches = d;
      this.updateBranchOptions();
      if (!this.editMode && !this.auth.isAdmin && !this.form.inv_branch) {
        const staffBranch = this.auth.currentUser?.branchId || this.auth.currentUser?.branchName;
        if (staffBranch) {
          const matched = this.branches.find(b =>
            String(b.b_id) === String(staffBranch).trim() ||
            (b.branch_name || '').trim().toLowerCase() === String(staffBranch).trim().toLowerCase()
          );
          if (matched) {
            this.form.inv_branch = matched.b_id;
            this.loadNextNo();
            this.loadBranchEmployees(matched.b_id, false);
          }
        }
      }
    });
    this.api.getLabourNames().subscribe(d => {
      this.labourNames = d;
      this.updateLabourCodeOptions();
    });
    // Do not load advisors & mechanics initially until a branch is selected

    this.isFromPreviousBills = this.route.snapshot.queryParams['from'] === 'previous';
    this.isFromReadyBills = this.route.snapshot.queryParams['from'] === 'ready';
    this.invoiceId = this.route.snapshot.params['id'] ? +this.route.snapshot.params['id'] : null;
    if (this.invoiceId) {
      this.editMode = true;
      this.loadInvoice(this.invoiceId);
    } else {
      this.api.getServerDate().subscribe({
        next: (res) => {
          this.form.inv_inv_date = res.date;
          this.form.inv_jcard_date = res.date;
        },
        error: () => {
          this.form.inv_inv_date = new Date().toISOString().split('T')[0];
          this.form.inv_jcard_date = new Date().toISOString().split('T')[0];
        }
      });
      this.form.inv_repair_typ = '';
      const staffBranch = this.auth.currentUser?.branchId || this.auth.currentUser?.branchName;
      if (staffBranch) {
        this.form.inv_branch = staffBranch;
        this.loadNextNo();
        this.loadBranchEmployees(staffBranch, false);
      }
    }
  }

  loadInvoice(id: number) {
    this.isLoading = true;
    this.api.getInvoice(id).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        this.form = res.invoice;
        
        if (this.isFromReadyBills) {
          this.titleService.setTitle(`Ready bill labour (${this.form.inv_job_card_no || ''})`);
        } else if (this.isFromPreviousBills) {
          this.titleService.setTitle(`Previous bill labour (${this.form.inv_job_card_no || ''})`);
        } else {
          this.titleService.setTitle(`Labour Invoice (${this.form.inv_job_card_no || ''})`);
        }

        if (this.form.inv_branch) {
          const numericBranch = Number(this.form.inv_branch);
          if (!isNaN(numericBranch) && numericBranch > 0) {
            this.form.inv_branch = numericBranch;
          }
          if (!this.isFromPreviousBills) {
            this.loadNextNo();
          }
        }
        this.form.inv_engine = this.form.inv_engine || this.form.in_engine;
        this.form.inv_cus_gstin = this.form.inv_cus_gstin || this.form.inv_gstin;

        const formatDate = (dateStr: string) => {
          if (!dateStr) return dateStr;
          const d = new Date(dateStr);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
        if (this.form.inv_inv_date) this.form.inv_inv_date = formatDate(this.form.inv_inv_date);
        if (this.form.inv_jcard_date) this.form.inv_jcard_date = formatDate(this.form.inv_jcard_date);
        if (this.form.inv_sale_date) this.form.inv_sale_date = formatDate(this.form.inv_sale_date);

        if (this.isFromReadyBills) {
          this.api.getServerDate().subscribe({
            next: (resDate) => {
              this.form.inv_inv_date = resDate.date;
            },
            error: () => {
              this.form.inv_inv_date = new Date().toISOString().split('T')[0];
            }
          });
        }

        this.items = res.items.map((it: any) => ({
          ic_labour_code: it.lc_lab_code,
          ic_particular: it.lc_lb_name,
          ic_hsn: it.lc_sacode,
          ic_qty: it.lc_qty || 1, // Add defaults if missing
          ic_rate: +it.lc_rate,
          ic_disc_per: +it.lc_disc_p,
          ic_disc: +it.lc_disc,
          ic_taxable_amt: +it.lc_tax_amunt,
          ic_sgst_p: +it.lc_sgst_p,
          ic_sgst_amt: +it.lc_sgst_a,
          ic_cgst_p: +it.lc_cgst_p,
          ic_cgst_amt: +it.lc_cgst_a,
          ic_total: +it.lc_amount,
          ic_type: it.lc_type
        }));
        this.calcTotals();

        // Update selected labels for Edit Mode
        if (this.branches.length > 0) this.updateBranchOptions();
        if (this.labourNames.length > 0) this.updateLabourCodeOptions();
        if (this.form.inv_branch) {
          this.loadBranchEmployees(this.form.inv_branch, false);
        }
      },
      error: () => {
        this.isLoading = false;
        this.notify.error('Failed to load invoice');
      }
    });
  }

  updateBranchOptions() {
    this.branchOptions = this.branches.map(b => `${b.branch_name} [${b.branch_id}]`);
    if (this.form.inv_branch) {
      const b = this.branches.find(x => x.b_id == this.form.inv_branch);
      this.selectedBranchLabel = b ? `${b.branch_name} [${b.branch_id}]` : '';
    }
  }

  updateAdvisorOptions() {
    this.advisorOptions = this.advisors.map(a => `${a.e_first_name} [${a.e_code}]`);
    if (this.form.inv_advisername) {
      const a = this.advisors.find(x => x.e_first_name == this.form.inv_advisername);
      this.selectedAdvisorLabel = a ? `${a.e_first_name} [${a.e_code}]` : this.form.inv_advisername;
    }
  }

  updateMechanicOptions() {
    this.mechanicOptions = this.mechanics.map(m => `${m.e_first_name} [${m.e_code}]`);
    if (this.form.inv_mechna) {
      const m = this.mechanics.find(x => x.e_first_name == this.form.inv_mechna);
      this.selectedMechanicLabel = m ? `${m.e_first_name} [${m.e_code}]` : this.form.inv_mechna;
    }
  }

  updateLabourCodeOptions() {
    this.labourCodeOptions = this.labourNames.map(l => `${l.l_code} - ${l.l_name}`);
    this.items.forEach(item => {
      if (item.ic_labour_code) {
        const match = this.labourNames.find(x => x.l_code === item.ic_labour_code);
        if (match) {
          item.ic_labour_label = `${match.l_code} - ${match.l_name}`;
        }
      }
    });
  }

  onBranchSelect(label: string) {
    if (!label) {
      this.form.inv_branch = '';
      this.selectedBranchLabel = '';
    } else {
      const b = this.branches.find(x => `${x.branch_name} [${x.branch_id}]` === label);
      if (b) {
        this.form.inv_branch = b.b_id;
        this.onBranchChange();
      }
    }
  }

  onAdvisorSelect(label: string) {
    if (!label) {
      this.form.inv_advisername = '';
      this.selectedAdvisorLabel = '';
    } else {
      const a = this.advisors.find(x => `${x.e_first_name} [${x.e_code}]` === label);
      if (a) {
        this.form.inv_advisername = a.e_first_name;
      }
    }
  }

  onMechanicSelect(label: string) {
    if (!label) {
      this.form.inv_mechna = '';
      this.selectedMechanicLabel = '';
    } else {
      const m = this.mechanics.find(x => `${x.e_first_name} [${x.e_code}]` === label);
      if (m) {
        this.form.inv_mechna = m.e_first_name;
      }
    }
  }

  loadNextNo() {
    if (this.form.inv_branch) {
      this.api.getNextInvoiceNo(this.form.inv_branch).subscribe(res => {
        this.display_inv_no = res.nextNo;
      });
    }
  }

  onJcardDateChange() {
    // Intentionally left blank: disabled auto-fill job card no on date change per user request
  }

  loadBranchEmployees(branchId: number | string, clearExisting: boolean = true) {
    if (clearExisting) {
      this.form.inv_advisername = '';
      this.form.inv_mechna = '';
      this.selectedAdvisorLabel = '';
      this.selectedMechanicLabel = '';
    }
    this.api.getMechanics(branchId).subscribe(d => {
      this.mechanics = d;
      this.updateMechanicOptions();
    });
    this.api.getAdvisors(branchId).subscribe(d => {
      this.advisors = d;
      this.updateAdvisorOptions();
    });
  }

  onBranchChange() {
    this.loadNextNo();
    if (this.form.inv_branch) {
      this.loadBranchEmployees(this.form.inv_branch, true);
    } else {
      // Branch cleared — clear mechanics and advisors
      this.mechanics = [];
      this.updateMechanicOptions();
      this.advisors = [];
      this.updateAdvisorOptions();
    }
  }

  newItem() {
    return {
      ic_labour_label: '',
      ic_labour_code: '',
      ic_particular: '',
      ic_hsn: '998729',
      ic_qty: 1,
      ic_rate: 0,
      ic_disc_per: 0,
      ic_disc: 0,
      ic_taxable_amt: 0,
      ic_sgst_p: 9,
      ic_sgst_amt: 0,
      ic_cgst_p: 9,
      ic_cgst_amt: 0,
      ic_total: 0,
      ic_type: 'Paid Service'
    };
  }

  addItem() { this.items.push(this.newItem()); }
  removeItem(i: number) { this.items.splice(i, 1); this.calcTotals(); }

  focusNextLabourCode(index: number) {
    // Determine the next index
    const nextIndex = index + 1;
    
    if (nextIndex >= this.items.length) {
      // If we are at the last item, add a new row
      this.addItem();
    }
    
    // Find the next searchable select in the view
    setTimeout(() => {
      // The searchable selects include Branch, Advisor, Mechanic, then the Labour Codes, then Job Types.
      // So we can't just pick by absolute index easily. Let's filter by the ones that have labour options
      // Or simply find the select-box of the next row.
      const selects = this.searchableSelects.toArray();
      // To find the right one, we know that there are fixed selects (Branch, Advisor, Mechanic = up to 3) 
      // + items.length * 2 (Labour Code, Job Type per row).
      // We can iterate the DOM directly or rely on a specific class.
      const containerId = 'tableScrollContainer';
      const container = document.getElementById(containerId);
      if (container) {
        const nextRow = container.querySelectorAll('tbody tr')[nextIndex];
        if (nextRow) {
          const nextSelectBox = nextRow.querySelector('.select-box') as HTMLElement;
          if (nextSelectBox) {
            nextSelectBox.focus();
            // Automatically open dropdown for next field for seamless entry
            nextSelectBox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
          }
        }
      }
    }, 50);
  }

  onLabourCodeSelect(i: number) {
    const label = this.items[i].ic_labour_label;
    if (!label) {
      this.items[i].ic_labour_code = '';
      this.items[i].ic_particular = '';
      this.items[i].ic_rate = 0;
      this.calcItem(i);
      return;
    }
    const found = this.labourNames.find(l => `${l.l_code} - ${l.l_name}` === label);
    if (found) {
      this.items[i].ic_labour_code = found.l_code;
      this.items[i].ic_particular = found.l_name;
      this.items[i].ic_hsn = found.l_hsn || '998729';
      this.items[i].ic_rate = Number(found.l_amount) || 0;
      const rType = (found.l_repair_type || '').trim().toLowerCase();
      if (rType === 'free service' || rType === 'free') {
        this.items[i].ic_type = 'Free Service';
      } else if (rType === 'expense') {
        this.items[i].ic_type = 'Expense';
      } else if (rType === 'paid service') {
        this.items[i].ic_type = 'Paid Service';
      }
      this.calcItem(i);
    }
  }

  private computeItemFields(item: any) {
    const type = (item.ic_type || '').trim().toLowerCase();
    if (type === 'expense' || type === 'free service' || type === 'free') {
      item.ic_disc = 0;
      item.ic_taxable_amt = 0;
      item.ic_cgst_amt = 0;
      item.ic_sgst_amt = 0;
      item.ic_total = 0;
    } else {
      const rate = Math.max(0, Number(item.ic_rate) || 0);
      const discPer = Math.min(100, Math.max(0, Number(item.ic_disc_per) || 0));
      const cgstP = Number(item.ic_cgst_p) || 9;
      const sgstP = Number(item.ic_sgst_p) || 9;
      item.ic_cgst_p = cgstP;
      item.ic_sgst_p = sgstP;
      item.ic_disc = +(rate * discPer / 100).toFixed(2);
      item.ic_taxable_amt = +(rate - item.ic_disc).toFixed(2);
      item.ic_cgst_amt = +(item.ic_taxable_amt * (cgstP / 100)).toFixed(2);
      item.ic_sgst_amt = +(item.ic_taxable_amt * (sgstP / 100)).toFixed(2);
      item.ic_total = +(item.ic_taxable_amt + item.ic_cgst_amt + item.ic_sgst_amt).toFixed(2);
    }
  }

  calcItem(i: number) {
    this.computeItemFields(this.items[i]);
    this.calcTotals();
  }

  recalculateAllItems() {
    this.items.forEach(item => this.computeItemFields(item));
    this.calcTotals();
  }

  calcTotals() {
    let taxableTotal = 0, cgstTotal = 0, sgstTotal = 0, discTotal = 0;
    this.items.forEach(item => {
      taxableTotal += (item.ic_taxable_amt || 0);
      cgstTotal += (item.ic_cgst_amt || 0);
      sgstTotal += (item.ic_sgst_amt || 0);
      discTotal += (item.ic_disc || 0);
    });
    this.form.inv_taxable_total = +taxableTotal.toFixed(2);
    this.form.inv_cgst = +cgstTotal.toFixed(2);
    this.form.inv_sgst = +sgstTotal.toFixed(2);
    this.form.inv_discount = +discTotal.toFixed(2);
    const grandTotal = taxableTotal + cgstTotal + sgstTotal;

    // As per reference screenshot, Total Payable Amount is the sum including taxes
    this.form.inv_total = +grandTotal.toFixed(2);
    this.form.inv_final_amount = +grandTotal.toFixed(2);
  }

  onRegBlur() {
    if (this.form.in_registr) {
      this.api.getCustomerByReg(this.form.in_registr).subscribe({
        next: (c: any) => {
          this.form.inv_cus = c.c_name;
          this.form.inv_cus_addres = c.c_address;
          this.form.inv_pho = c.c_contact_no;
          this.form.inv_email = c.c_email;
          this.form.inv_cus_gstin = c.gstin_no;
          this.form.inv_modl = c.model_name;
          this.form.inv_chassis = c.c_chassis_no;
          this.form.inv_engine = c.c_engine_no;
          if (c.c_sales_date) {
            const d = new Date(c.c_sales_date);
            if (!isNaN(d.getTime())) {
              this.form.inv_sale_date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            }
          }
        },
        error: () => {
          this.pendingRegNo = this.form.in_registr;
          this.showAddCustomerModal = true;
        }
      });
    }
  }

  onCustomerAdded(c: any) {
    this.form.inv_cus = c.c_name;
    this.form.inv_cus_addres = c.c_address;
    this.form.inv_pho = c.c_contact_no;
    this.form.inv_email = c.c_email;
    this.form.inv_cus_gstin = c.gstin_no;
    this.form.inv_modl = c.model_name;
    this.form.inv_chassis = c.c_chassis_no;
    this.form.inv_engine = c.c_engine_no;
    if (c.c_sales_date) {
      const d = new Date(c.c_sales_date);
      if (!isNaN(d.getTime())) {
        this.form.inv_sale_date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }
    }
    this.showAddCustomerModal = false;
  }

  onJobCardBlur() {
    if (this.form.inv_job_card_no) {
      this.api.checkJobCardDuplicate(this.form.inv_job_card_no, this.invoiceId || undefined).subscribe({
        next: (res) => {
          this.jobCardExistsError = res.exists;
          if (this.jobCardExistsError) {
            this.notify.error('Jobcard number already exists (' + this.form.inv_job_card_no + ')');
          }
        },
        error: (err) => {
          console.error('Error checking job card:', err);
          // Don't show a popup for 404, assume backend just needs a restart, but maybe alert
          if (err.status === 404) {
            this.notify.error('Backend needs to be restarted to check job cards.');
          }
        }
      });
    } else {
      this.jobCardExistsError = false;
    }
  }

  private validateForm(isBilling: boolean): boolean {
    const missing: string[] = [];
    if (!this.form.inv_branch) missing.push('Branch Name');
    if (!this.form.inv_job_card_no) missing.push('Jobcard No');
    if (!this.form.inv_jcard_date) missing.push('Jobcard Date');
    if (this.isFromPreviousBills && !this.form.inv_no) missing.push('Invoice No');
    if (!this.form.inv_inv_date) missing.push('Invoice Date');
    if (!this.form.in_registr) missing.push('Registration No');
    if (!this.form.inv_modl) missing.push('Model Name');
    if (!this.form.inv_km) missing.push('KM Reading');
    if (!this.form.inv_cus) missing.push('Customer Name');
    if (!this.form.inv_pho) missing.push('Mobile Number');
    if (!this.form.inv_type) missing.push('Invoice Type');
    if (isBilling) {
      if (!this.form.inv_advisername) missing.push('Advisor Name');
      if (!this.form.inv_mechna) missing.push('Mechanic Name');
    }
    if (!this.form.inv_repair_typ) missing.push('Repair Type');
    
    if (this.jobCardExistsError) {
        this.notify.error('Cannot save: Jobcard number already exists.');
        return false;
    }

    if (missing.length > 0) {
      this.notify.error(`Please fill missing mandatory fields: ${missing.join(', ')}`);
      return false;
    }


    if (this.items.length === 0) {
      this.notify.error('Please add at least one line item');
      return false;
    }
    const hasEmptyItem = this.items.some(item => !item.ic_particular || item.ic_particular.trim() === '' || item.ic_particular === '-Select-');
    if (hasEmptyItem) {
      this.notify.error('Please select a valid Labour for all line items');
      return false;
    }

    return true;
  }

  onAddToReadyForBill() {
    if (this.isSubmitting) return;
    if (!this.validateForm(false)) return;
    if (this.items.length === 0) {
      this.notify.error('Please add at least one line item');
      return;
    }
    const hasEmpty = this.items.some(item => !item.ic_particular || item.ic_particular.trim() === '' || item.ic_particular === '-Select-');
    if (hasEmpty) {
      this.notify.error('Please select a valid Labour for all line items');
      return;
    }

    this.recalculateAllItems();
    this.isSubmitting = true;
    this.isLoading = true;

    this.form.items = this.items.map(it => ({
      ...it,
      ic_rate: it.ic_rate || 0,
      ic_disc_per: it.ic_disc_per || 0,
      ic_disc: it.ic_disc || 0,
      ic_taxable_amt: it.ic_taxable_amt || 0,
      ic_sgst_amt: it.ic_sgst_amt || 0,
      ic_cgst_amt: it.ic_cgst_amt || 0,
      ic_total: it.ic_total || 0,
      lc_cess: it.lc_cess || 0,
      ic_qty: it.ic_qty || 1
    }));
    if (!this.isFromPreviousBills) {
      this.form.inv_no = ''; // Ensure we do not save the display invoice number
    }

    const payload = { ...this.form, status: 0 };
    if (payload.inv_inv_date && typeof payload.inv_inv_date.format === 'function') {
      payload.inv_inv_date = payload.inv_inv_date.format('YYYY-MM-DD');
    }
    if (payload.inv_jcard_date && typeof payload.inv_jcard_date.format === 'function') {
      payload.inv_jcard_date = payload.inv_jcard_date.format('YYYY-MM-DD');
    }

    if (this.editMode && this.invoiceId) {
      this.api.updateInvoice(this.invoiceId, payload).subscribe({
        next: () => {
          this.isLoading = false;
          // Keep this.isSubmitting = true to prevent clicks during navigation redirect window
          this.notify.success('Invoice updated successfully');
          const basePath = this.auth.isAdmin ? '/admin' : '/staff';
          setTimeout(() => {
            this.router.navigate([`${basePath}/invoice/ready/labour`]);
          }, 1500);
        },
        error: (e: any) => {
          this.isLoading = false;
          this.isSubmitting = false;
          this.notify.error(e.error?.message || 'Error updating invoice');
        }
      });
    } else {
      payload.ready_status = 1;
      payload.status = 0;
      this.api.createLabourInvoice(payload).subscribe({
        next: (res: any) => {
          this.invoiceId = res.id;
          this.isLoading = false;
          // Keep this.isSubmitting = true to prevent clicks during navigation redirect window
          this.notify.success('Invoice saved and marked as Ready for Bill');
          const basePath = this.auth.isAdmin ? '/admin' : '/staff';
          setTimeout(() => {
            this.router.navigate([`${basePath}/invoice/ready/labour`]);
          }, 1500);
        },
        error: (e: any) => {
          this.isLoading = false;
          this.isSubmitting = false;
          this.notify.error(e.error?.message || 'Error saving invoice');
        }
      });
    }
  }

  onSaveBill() {
    if (this.isSubmitting) return;
    if (!this.validateForm(true)) return;

    this.recalculateAllItems();
    this.isSubmitting = true;
    this.isLoading = true;

    this.form.items = this.items.map(it => ({
      ...it,
      ic_rate: it.ic_rate || 0,
      ic_disc_per: it.ic_disc_per || 0,
      ic_disc: it.ic_disc || 0,
      ic_taxable_amt: it.ic_taxable_amt || 0,
      ic_sgst_amt: it.ic_sgst_amt || 0,
      ic_cgst_amt: it.ic_cgst_amt || 0,
      ic_total: it.ic_total || 0,
      lc_cess: it.lc_cess || 0,
      ic_qty: it.ic_qty || 1
    }));

    if (this.editMode && this.invoiceId) {
      const payload = { ...this.form };
      if (this.isFromPreviousBills) payload.isFinalized = true;
      if (payload.inv_inv_date && typeof payload.inv_inv_date.format === 'function') {
        payload.inv_inv_date = payload.inv_inv_date.format('YYYY-MM-DD');
      }
      if (payload.inv_jcard_date && typeof payload.inv_jcard_date.format === 'function') {
        payload.inv_jcard_date = payload.inv_jcard_date.format('YYYY-MM-DD');
      }

      this.api.updateInvoice(this.invoiceId, payload).subscribe({
        next: () => {
          this.isLoading = false;
          // Keep this.isSubmitting = true to prevent clicks during navigation redirect window
          this.notify.success('Invoice updated successfully');
          setTimeout(() => {
            const basePath = this.auth.isAdmin ? '/admin' : '/staff';
            this.router.navigate([`${basePath}/reports/previous-bills/labour`]);
          }, 1500);
        },
        error: (e: any) => {
          this.isLoading = false;
          this.isSubmitting = false;
          this.notify.error(e.error?.message || 'Error updating invoice');
        }
      });
    } else {
      this.isSubmitting = false;
      this.isLoading = false;
    }
  }

  finalizeBeforeAction(callback: Function) {
    if (this.isSubmitting) return;
    if (!this.validateForm(true)) return;

    this.recalculateAllItems();
    this.isSubmitting = true;
    this.isLoading = true;

    this.form.items = this.items.map(it => ({
      ...it,
      ic_rate: it.ic_rate || 0,
      ic_disc_per: it.ic_disc_per || 0,
      ic_disc: it.ic_disc || 0,
      ic_taxable_amt: it.ic_taxable_amt || 0,
      ic_sgst_amt: it.ic_sgst_amt || 0,
      ic_cgst_amt: it.ic_cgst_amt || 0,
      ic_total: it.ic_total || 0,
      lc_cess: it.lc_cess || 0,
      ic_qty: it.ic_qty || 1
    }));
    if (!this.isFromPreviousBills) {
      this.form.inv_no = ''; // Ensure we do not save the display invoice number
    }

    const payload = { ...this.form, status: 0 };
    if (payload.inv_inv_date && typeof payload.inv_inv_date.format === 'function') {
      payload.inv_inv_date = payload.inv_inv_date.format('YYYY-MM-DD');
    }
    if (payload.inv_jcard_date && typeof payload.inv_jcard_date.format === 'function') {
      payload.inv_jcard_date = payload.inv_jcard_date.format('YYYY-MM-DD');
    }

    this.api.finalizeInvoice(this.invoiceId || null, payload).subscribe({
      next: (res: any) => {
        if (res && res.inv_id) {
           this.invoiceId = res.inv_id;
        }
        this.isLoading = false;
        // Keep this.isSubmitting = true so that clicks while print pop-up is shown / redirecting are blocked
        callback();
      },
      error: (e: any) => { 
        this.isLoading = false; 
        this.isSubmitting = false;
        this.notify.error(e.error?.message || 'Error finalizing invoice'); 
      }
    });
  }

  onPrint() {
    this.finalizeBeforeAction(() => {
      this.printInvoice();
      this.notify.success('Invoice finalized and print triggered.');
      setTimeout(() => {
        const basePath = this.auth.isAdmin ? '/admin' : '/staff';
        this.router.navigate([`${basePath}/reports/previous-bills/labour`]);
      }, 1500);
    });
  }

  printInvoice() {
    if (!this.invoiceId) return;

    if (environment.newPDFInvoicePrint) {
      const pdfTitle = `${this.form.inv_no || this.invoiceId} - Labour Invoice`;
      const pdfWindow = window.open('', '_blank');
      this.api.getInvoicePdfData(this.invoiceId).subscribe({
        next: (res: any) => {
          this.invoicePdfService.generateAndOpenPDF(res.invoice, res.items, pdfWindow, pdfTitle);
        },
        error: (err) => {
          if (pdfWindow) pdfWindow.close();
          console.error(err);
          this.notify.error('Failed to fetch PDF data');
        }
      });
    } else {
      const filename = `${this.form.inv_no || this.invoiceId} - invoice`;
      let url = this.api.getInvoicePDFUrl(this.invoiceId, filename);
      window.open(url, '_blank');
    }
  }



  scrollTableUp() {
    const el = document.getElementById('tableScrollContainer');
    if (el) el.scrollTop -= 60;
  }

  scrollTableDown() {
    const el = document.getElementById('tableScrollContainer');
    if (el) el.scrollTop += 60;
  }
}
