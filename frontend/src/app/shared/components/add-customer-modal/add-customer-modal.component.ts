import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SearchableSelectComponent } from '../searchable-select/searchable-select.component';

@Component({
  selector: 'app-add-customer-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchableSelectComponent],
  templateUrl: './add-customer-modal.component.html',
  styleUrls: ['./add-customer-modal.component.css']
})
export class AddCustomerModalComponent implements OnInit {
  @Input() registrationNumber: string = '';
  @Output() customerAdded = new EventEmitter<any>();
  @Output() close = new EventEmitter<void>();

  form: any = {};
  models: any[] = [];
  modelOptions: string[] = [];
  chassisExistsError: boolean = false;
  duplicateChassisRegNo: string = '';
  isSubmitting: boolean = false;

  constructor(private api: ApiService, private notify: NotificationService) {}

  ngOnInit() {
    this.form.c_reg_no = this.registrationNumber;
    this.api.getModels().subscribe((d: any[]) => {
      this.models = d;
      this.modelOptions = d.map(m => m.mod_name);
    });
  }

  sanitizeContactNo() {
    this.form.c_contact_no = (this.form.c_contact_no || '').replace(/\D/g, '').slice(0, 10);
  }

  onContactInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const sanitizedValue = (input.value || '').replace(/\D/g, '').slice(0, 10);
    input.value = sanitizedValue;
    this.form.c_contact_no = sanitizedValue;
  }

  blockNonNumericKey(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const allowedKeys = ['Backspace', 'Delete', 'Tab', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (allowedKeys.includes(event.key)) {
      return;
    }

    if (!/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  }

  blockNonNumericPaste(event: ClipboardEvent) {
    const pastedText = event.clipboardData?.getData('text') || '';
    if (!/^\d*$/.test(pastedText)) {
      event.preventDefault();
    }
  }

  sanitizeGstinNo() {
    this.form.gstin_no = (this.form.gstin_no || '').replace(/[^0-9a-z]/gi, '').slice(0, 15).toUpperCase();
  }

  onChassisChange(value: string) {
    this.form.c_chassis_no = (value || '').toUpperCase();
    this.chassisExistsError = false;
    this.duplicateChassisRegNo = '';
  }

  onChassisBlur() {
    const chassis = (this.form.c_chassis_no || '').trim().toUpperCase();
    this.form.c_chassis_no = chassis;
    if (!chassis) {
      this.chassisExistsError = false;
      this.duplicateChassisRegNo = '';
      return;
    }

    this.api.checkChassis(chassis).subscribe({
      next: (res) => {
        this.chassisExistsError = res.exists;
        this.duplicateChassisRegNo = res.reg_no || '';
        if (this.chassisExistsError) {
          this.notify.error(
            res.reg_no
              ? `Chassis number already exists for Registration No: ${res.reg_no}`
              : `Chassis number already exists (${chassis})`
          );
        }
      },
      error: (err) => {
        console.error('Error checking chassis number:', err);
      }
    });
  }

  onSubmit() {
    if (this.isSubmitting) {
      return;
    }
    this.form.c_reg_no = (this.form.c_reg_no || '').trim().toUpperCase();
    this.form.c_chassis_no = (this.form.c_chassis_no || '').trim().toUpperCase();

    if (!this.form.c_name || !this.form.c_reg_no || !this.form.c_chassis_no || !this.form.c_engine_no || !this.form.model_name) {
      this.notify.error('Name, Reg No, Chassis No, Engine No, and Model Name are required');
      return;
    }
    this.sanitizeContactNo();
    this.sanitizeGstinNo();
    if (this.form.c_contact_no && this.form.c_contact_no.length !== 10) {
      this.notify.error('Contact number must be exactly 10 digits');
      return;
    }
    if (this.form.gstin_no && this.form.gstin_no.length > 15) {
      this.notify.error('GSTIN must not exceed 15 characters');
      return;
    }

    this.isSubmitting = true;
    this.api.checkChassis(this.form.c_chassis_no).subscribe({
      next: (checkRes) => {
        if (checkRes.exists) {
          this.isSubmitting = false;
          this.chassisExistsError = true;
          this.duplicateChassisRegNo = checkRes.reg_no || '';
          this.notify.error(
            checkRes.reg_no
              ? `Chassis number already exists for Registration No: ${checkRes.reg_no}`
              : `Chassis number already exists (${this.form.c_chassis_no})`
          );
          return;
        }

        this.api.createCustomer(this.form).subscribe({
          next: (res: any) => {
            this.isSubmitting = false;
            this.notify.success('Customer added successfully');
            // Fetch the newly created customer to return full details
            this.api.getCustomer(res.id).subscribe(customer => {
              this.customerAdded.emit(customer);
            });
          },
          error: (e: any) => {
            this.isSubmitting = false;
            if ((e.error?.message || '').toLowerCase().includes('chassis')) {
              this.chassisExistsError = true;
            }
            this.notify.error(e.error?.message || 'Error adding customer');
          }
        });
      },
      error: () => {
        // Fallback directly to createCustomer if check request itself fails unexpectedly
        this.api.createCustomer(this.form).subscribe({
          next: (res: any) => {
            this.isSubmitting = false;
            this.notify.success('Customer added successfully');
            this.api.getCustomer(res.id).subscribe(customer => {
              this.customerAdded.emit(customer);
            });
          },
          error: (e: any) => {
            this.isSubmitting = false;
            if ((e.error?.message || '').toLowerCase().includes('chassis')) {
              this.chassisExistsError = true;
            }
            this.notify.error(e.error?.message || 'Error adding customer');
          }
        });
      }
    });
  }

  onCancel() {
    this.close.emit();
  }
}
