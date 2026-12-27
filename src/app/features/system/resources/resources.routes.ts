import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';

export default [
   
     {path:'',canActivate:[systemUiAccessGuard],data:{uiKeys:['system.resources']},loadComponent:()=>import('./resource-list/resource-list.component').then(x=>x.ResourceListComponent) },
     {path:'create',canActivate:[systemUiAccessGuard],loadComponent:()=>import('./resource-form/resource-form.component').then(x=>x.ResourceFormComponent),data:{breadcrumb: 'منبع  جدید',uiKeys:['system.resources.create'],rootUiKey:'system.resources',deniedList:'/system/resources'} },
     {path:':resourceId/edit',canActivate:[systemUiAccessGuard],loadComponent:()=>import('./resource-form/resource-form.component').then(x=>x.ResourceFormComponent),data:{breadcrumb: 'ویرایش منبع',uiKeys:['system.resources.edit'],rootUiKey:'system.resources',deniedList:'/system/resources'} },
     {path:':resourceId/uiResources',loadChildren:()=>import('./ui-resources/ui-resources.routes') },
     {path:':resourceId/apiResources',loadChildren:()=>import('./api-resources/api-resources.routes') },
     {path:':resourceId/permissions',loadChildren:()=>import('./permissions/permissions.routes') },
] as Routes;