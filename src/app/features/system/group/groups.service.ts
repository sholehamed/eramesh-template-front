import { Injectable } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { GridQuery, PagedList } from '../../../shared/components/grid-components';
import { BaseService } from '../../../shared/services/base.service';

export interface GroupMemberRow {
    id: string; userName: string; firstName: string | null; lastName: string | null;
    isActive: boolean; isMember: boolean; canAssign: boolean; canRemove: boolean;
}
export interface GroupMemberPage extends PagedList { data: GroupMemberRow[]; }

@Injectable({ providedIn: 'root' })
export class GroupsService extends BaseService {
    constructor() { super('/system/Groups/'); }
    membersPagedList(groupId: string, query: GridQuery) {
        return this.http.post<PagedList>(this.baseUrl + `${groupId}/members`, query, { responseType: 'json' });
    }
    memberCatalog(groupId: string, query: GridQuery) {
        const search = query.filters.find(f => f.filterBy === '__global')?.value ?? '';
        const params = new HttpParams().set('pageNumber', query.pageNumber).set('pageSize', query.pageSize).set('search', search);
        return this.http.get<GroupMemberPage>(this.baseUrl + encodeURIComponent(groupId) + '/members/catalog', { params });
    }
    setMember(groupId: string, userId: string, assigned: boolean) {
        const url = this.baseUrl + encodeURIComponent(groupId);
        return assigned ? this.http.post<void>(url + '/addmembers', { userIds: [userId] }) :
            this.http.delete<void>(url + '/members/' + encodeURIComponent(userId));
    }
}
