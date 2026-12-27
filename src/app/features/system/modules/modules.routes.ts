import { Routes } from '@angular/router';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';

export default [
   
     {path:'',canActivate:[systemUiAccessGuard],data:{uiKeys:['system.modules']},loadComponent:()=>import('./module-list/module-list.component').then(x=>x.ModuleListComponent) },
     {path:'create',canActivate:[systemUiAccessGuard],loadComponent:()=>import('./module-form/module-form.component').then(x=>x.ModuleFormComponent) ,data:{breadcrumb:'ماژول جدید',uiKeys:['system.modules.create'],rootUiKey:'system.modules',deniedList:'/system/modules'}},
     {path:':moduleId/edit',canActivate:[systemUiAccessGuard],loadComponent:()=>import('./module-form/module-form.component').then(x=>x.ModuleFormComponent),data:{breadcrumb:'ویرایش ماژول',uiKeys:['system.modules.edit'],rootUiKey:'system.modules',deniedList:'/system/modules'} },
] as Routes;