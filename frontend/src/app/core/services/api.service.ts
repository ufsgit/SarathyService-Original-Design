import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) { }

  // --- Brand ---
  getActiveBrand(): Observable<any> { return this.http.get<any>(`${this.baseUrl}/brand/active`); }

  // --- Branches ---
  getBranches(): Observable<any[]> { return this.http.get<any[]>(`${this.baseUrl}/branches`); }
  getBranch(id: number): Observable<any> { return this.http.get<any>(`${this.baseUrl}/branches/${id}`); }
  createBranch(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/branches`, data); }
  updateBranch(id: number, data: any): Observable<any> { return this.http.put(`${this.baseUrl}/branches/${id}`, data); }
  deleteBranch(id: number): Observable<any> { return this.http.delete(`${this.baseUrl}/branches/${id}`); }
  getPaginatedBranches(page: number = 1, pageSize: number = 10, search: string = ''): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/branches/paginated`, { params: { page: page.toString(), pageSize: pageSize.toString(), search } });
  }

  // --- Employees ---
  getEmployees(): Observable<any[]> { return this.http.get<any[]>(`${this.baseUrl}/employees`); }
  getEmployee(id: number): Observable<any> { return this.http.get<any>(`${this.baseUrl}/employees/${id}`); }
  createEmployee(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/employees`, data); }
  updateEmployee(id: number, data: any): Observable<any> { return this.http.put(`${this.baseUrl}/employees/${id}`, data); }
  updateEmployeeStatus(id: number, status: any): Observable<any> { return this.http.put(`${this.baseUrl}/employees/${id}/status`, { status }); }
  updateEmployeeLogin(id: number, data: any): Observable<any> { return this.http.put(`${this.baseUrl}/employees/${id}/login`, data); }
  getEmployeeLogin(id: number): Observable<any> { return this.http.get(`${this.baseUrl}/employees/${id}/login`); }
  deleteEmployee(id: number): Observable<any> { return this.http.delete(`${this.baseUrl}/employees/${id}`); }
  getPaginatedEmployees(page: number = 1, pageSize: number = 10, search: string = ''): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/employees/paginated`, { params: { page: page.toString(), pageSize: pageSize.toString(), search } });
  }
  getMechanics(branchId?: number | string): Observable<any[]> {
    const params: any = {};
    if (branchId) params['branchId'] = branchId.toString();
    return this.http.get<any[]>(`${this.baseUrl}/employees/mechanics`, { params });
  }
  getAdvisors(branchId?: number | string): Observable<any[]> {
    const params: any = {};
    if (branchId) params['branchId'] = branchId.toString();
    return this.http.get<any[]>(`${this.baseUrl}/employees/advisors`, { params });
  }

  // --- Labours ---
  getLabours(): Observable<any[]> { return this.http.get<any[]>(`${this.baseUrl}/labours`); }
  getLabour(id: number): Observable<any> { return this.http.get<any>(`${this.baseUrl}/labours/${id}`); }
  createLabour(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/labours`, data); }
  updateLabour(id: number, data: any): Observable<any> { return this.http.put(`${this.baseUrl}/labours/${id}`, data); }
  deleteLabour(id: number): Observable<any> { return this.http.delete(`${this.baseUrl}/labours/${id}`); }
  getPaginatedLabours(page: number = 1, pageSize: number = 10, search: string = ''): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/labours/paginated`, { params: { page: page.toString(), pageSize: pageSize.toString(), search } });
  }

  // --- Customers ---
  getPaginatedCustomers(page: number = 1, pageSize: number = 10, search: string = ''): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/customers/paginated`, { params: { page: page.toString(), pageSize: pageSize.toString(), search } });
  }
  getCustomers(branchId?: number): Observable<any[]> {
    const params: any = {};
    if (branchId) params['branchId'] = branchId.toString();
    return this.http.get<any[]>(`${this.baseUrl}/customers`, { params });
  }
  checkJobCardDuplicate(jobcard: string, excludeId?: number): Observable<{exists: boolean}> {
    let params = new HttpParams().set('jobcard', jobcard);
    if (excludeId) params = params.set('excludeId', excludeId.toString());
    return this.http.get<{exists: boolean}>(`${this.baseUrl}/invoices/check-jobcard`, { params });
  }
  getCustomer(id: number): Observable<any> { return this.http.get<any>(`${this.baseUrl}/customers/${id}`); }
  getCustomerByReg(regNo: string): Observable<any> { return this.http.get<any>(`${this.baseUrl}/customers/reg/${regNo}`); }
  searchCustomers(q: string): Observable<any[]> { return this.http.get<any[]>(`${this.baseUrl}/customers/search`, { params: { q } }); }
  createCustomer(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/customers`, data); }
  updateCustomer(id: number, data: any): Observable<any> { return this.http.put(`${this.baseUrl}/customers/${id}`, data); }
  deleteCustomer(id: number): Observable<any> { return this.http.delete(`${this.baseUrl}/customers/${id}`); }
  checkRegistration(reg_no: string): Observable<any> { return this.http.post(`${this.baseUrl}/customers/check-registration`, { reg_no }); }
  checkChassis(chassis_no: string, exclude_id?: number): Observable<{ exists: boolean; reg_no?: string | null }> {
    const normalized = (chassis_no || '').trim().toUpperCase();
    return this.http.post<{ exists: boolean; reg_no?: string | null }>(`${this.baseUrl}/customers/check-chassis`, { chassis_no: normalized, exclude_id }).pipe(
      catchError((err) => {
        if (err.status === 404) {
          return this.getPaginatedCustomers(1, 50, normalized).pipe(
            map((res: any) => {
              const rows: any[] = res?.data || [];
              const match = rows.find(r =>
                (r.c_chassis_no || '').trim().toUpperCase() === normalized &&
                (!exclude_id || Number(r.c_id) !== Number(exclude_id))
              );
              return { exists: !!match, reg_no: match?.c_reg_no || null };
            })
          );
        }
        return throwError(() => err);
      })
    );
  }

  // --- Vehicle Models ---
  getModels(): Observable<any[]> { return this.http.get<any[]>(`${this.baseUrl}/models`); }
  getModel(id: number): Observable<any> { return this.http.get<any>(`${this.baseUrl}/models/${id}`); }
  createModel(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/models`, data); }
  updateModel(id: number, data: any): Observable<any> { return this.http.put(`${this.baseUrl}/models/${id}`, data); }
  deleteModel(id: number): Observable<any> { return this.http.delete(`${this.baseUrl}/models/${id}`); }
  getPaginatedModels(page: number = 1, pageSize: number = 10, search: string = ''): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/models/paginated`, { params: { page: page.toString(), pageSize: pageSize.toString(), search } });
  }

  // --- Insurance Companies ---
  getInsuranceCompanies(): Observable<any[]> { return this.http.get<any[]>(`${this.baseUrl}/insurance-companies`); }
  getInsuranceCompany(id: number): Observable<any> { return this.http.get<any>(`${this.baseUrl}/insurance-companies/${id}`); }
  createInsuranceCompany(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/insurance-companies`, data); }
  updateInsuranceCompany(id: number, data: any): Observable<any> { return this.http.put(`${this.baseUrl}/insurance-companies/${id}`, data); }
  deleteInsuranceCompany(id: number): Observable<any> { return this.http.delete(`${this.baseUrl}/insurance-companies/${id}`); }
  getPaginatedInsurance(page: number = 1, pageSize: number = 10, search: string = ''): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/insurance-companies/paginated`, { params: { page: page.toString(), pageSize: pageSize.toString(), search } });
  }

  // --- Invoices ---
  createLabourInvoice(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/invoices/labour`, data); }
  createInsuranceInvoice(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/invoices/insurance`, data); }
  getLabourInvoices(branchId?: number): Observable<any[]> {
    const url = branchId ? `${this.baseUrl}/invoices/labour/list?branchId=${branchId}` : `${this.baseUrl}/invoices/labour/list`;
    return this.http.get<any[]>(url);
  }
  getInsuranceInvoices(branchId?: number): Observable<any[]> {
    const url = branchId ? `${this.baseUrl}/invoices/insurance/list?branchId=${branchId}` : `${this.baseUrl}/invoices/insurance/list`;
    return this.http.get<any[]>(url);
  }
  getInvoice(id: number): Observable<any> { return this.http.get<any>(`${this.baseUrl}/invoices/${id}`); }
  updateInvoice(id: number, data: any): Observable<any> { return this.http.put(`${this.baseUrl}/invoices/${id}`, data); }
  finalizeInvoice(id: number | null, data?: any): Observable<any> { 
    return this.http.post(`${this.baseUrl}/invoices/${id || 0}/finalize`, data || {}); 
  }
  markInvoiceReady(id: number): Observable<any> { return this.http.put(`${this.baseUrl}/invoices/${id}/ready`, {}); }
  getReadyLabourBills(params?: any): Observable<any> { return this.http.get<any>(`${this.baseUrl}/invoices/ready/labour`, { params }); }
  getReadyInsuranceBills(params?: any): Observable<any> { return this.http.get<any>(`${this.baseUrl}/invoices/ready/insurance`, { params }); }
  getNextInvoiceNo(branchId: number | string): Observable<any> { return this.http.get<any>(`${this.baseUrl}/invoices/next-no`, { params: { branchId: branchId.toString() } }); }
  getServerDate(): Observable<any> { return this.http.get<any>(`${this.baseUrl}/invoices/server-date`); }
  getLabourNames(): Observable<any[]> { return this.http.get<any[]>(`${this.baseUrl}/invoices/labour-names`); }

  // --- Job Cards ---
  createJobCard(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/jobcards`, data); }
  getJobCards(branchId?: number): Observable<any[]> {
    const url = branchId ? `${this.baseUrl}/jobcards?branchId=${branchId}` : `${this.baseUrl}/jobcards`;
    return this.http.get<any[]>(url);
  }
  getJobCard(id: number): Observable<any> { return this.http.get<any>(`${this.baseUrl}/jobcards/${id}`); }

  getNextJobCardNo(date?: string): Observable<any> {
    const params: any = {};
    if (date) params['date'] = date;
    return this.http.get<any>(`${this.baseUrl}/jobcards/next-number`, { params });
  }

  // --- Reports ---
  getJobCardSummary(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/reports/job-card-summary`, data); }
  getJobCardStatement(data: any): Observable<any> { return this.http.post(`${this.baseUrl}/reports/job-card-statement`, data); }
  getPreviousLabourBills(params?: any): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/reports/previous-bills/labour`, { params });

  }
  getPreviousInsuranceBills(params?: any): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/reports/previous-bills/insurance`, { params });
  }
  getFilterOptions(): Observable<any> { return this.http.get<any>(`${this.baseUrl}/reports/filter-options`); }

  // --- Vehicle History ---
  searchVehicleHistory(reg_no: string): Observable<any> { return this.http.post(`${this.baseUrl}/vehicle-history/search`, { reg_no }); }
  searchVehicleRegNo(query: string): Observable<string[]> { return this.http.get<string[]>(`${this.baseUrl}/vehicle-history/search-reg`, { params: { q: query } }); }
  
  getVehicleHistoryPDFUrl(regNo: string): string { return `${this.baseUrl}/vehicle-history/pdf/${encodeURIComponent(regNo + ' - vehicle history.pdf')}?reg_no=${regNo}`; }
  
  getInvoicePDFUrl(id: number, filename?: string): string { 
    return filename ? `${this.baseUrl}/invoices/${id}/pdf/${filename}.pdf` : `${this.baseUrl}/invoices/${id}/pdf`; 
  }
  
  getInvoiceWordUrl(id: number): string { return `${this.baseUrl}/invoices/${id}/word`; }

  getInvoicePdfData(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/pdf/invoice-data/${id}`);
  }
}
