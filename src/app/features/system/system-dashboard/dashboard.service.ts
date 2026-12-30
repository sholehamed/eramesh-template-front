import { HttpClient } from "@angular/common/http"
import { Injectable, inject } from "@angular/core"
import { Observable } from "rxjs"
import { environment } from "../../../../environments/environment"

export interface DashboardDay { day: string; count: number }

export interface SuperDashboardDto{
    tenantRegistrations?: DashboardDay[]
    userRegistrations?: DashboardDay[]
    settledOrdersByDay?: DashboardDay[]
    totalTenants:number
    activeTenants:number
    totalUsers:number
    totalRoles:number
    totalPermissions:number
    inactiveTenants:number
    activeUsers:number
    systemUsers:number
    tenantUsers:number
    totalGroups:number
    totalModules:number
    publishedPlanVersions:number
    pendingPlanOrders:number
    settledPlanOrders:number
    activeSubscriptionPeriods:number
    recentTenants: { id: string; name: string; slug: string; isActive: boolean; createdAt: string }[]
}

@Injectable({
    providedIn: 'root'
})export class DashboardService {
private http:HttpClient=inject(HttpClient)
private baseUrl=environment.apiUrl+'/system/Dashboard/'
    getSuperDashboard():Observable<SuperDashboardDto>{
        return this.http.get<SuperDashboardDto>(this.baseUrl+'super-dashboard',{responseType:'json'})
    }
}