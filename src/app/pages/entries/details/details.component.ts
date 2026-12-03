import { Component, OnDestroy } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatTableDataSource } from '@angular/material/table';
import { ActivatedRoute, Router } from '@angular/router';
import { DetailDialog } from 'src/app/components/dialogs/detail/detail.dialog';
import { DetailProductDialog } from 'src/app/components/dialogs/detailProduct/detailProduct.dialog';
import { AlertDialog, ConfirmDialog, PromtDialog } from 'src/app/components/dialogs/dialogs.component';
import { Detail } from 'src/app/interfaces/detail';
import { DetailProduct } from 'src/app/interfaces/detailProduct';
import { Entry } from 'src/app/interfaces/entry';
import { DetailProductService } from 'src/app/services/detailProduct.service';
import { EntryService } from 'src/app/services/entry.service';
import { NavService } from 'src/app/services/nav.service';

@Component({
  selector: 'app-details',
  templateUrl: './details.component.html',
  styleUrls: ['./details.component.sass']
})
export class DetailsComponent implements OnDestroy {
  id:string
  entry:Entry
  loading:boolean = true
  paidAmount: number | null = 0
  paidAmountSaving = false
  paidAmountStatus = ''
  private paidAmountSaveTimer?: ReturnType<typeof setTimeout>
  displayedColumns: string[] = [ 'name', 'lockers','price','cant','total','paid'];
  displayedProductColumns: string[] = [ 'name', 'price','cant','state', 'total'];
  dataSource: MatTableDataSource<Detail>;
  dataProductSource: MatTableDataSource<DetailProduct>;
  constructor(
    private router:Router,
    private entryService:EntryService,
    private dialog: MatDialog,
    private route:ActivatedRoute,
    private detailProductService:DetailProductService,
    private utilService:NavService
    ) {
      this.utilService.getUser().subscribe(user => this.role = user?.role.name || '')
      this.route.paramMap.subscribe(
        params =>{
          this.id = params.get('id')!;
        })

  }
  role = ''

  canManageSales(){
    return this.role === 'admin' || this.role === 'user' || this.role === 'receptionist'
  }

  canRegisterDetails(){
    return this.canManageSales() || this.role === 'delivery'
  }

  canCloseEntry(){
    return this.canManageSales()
  }
  ngAfterViewInit() {
    this.loadData()
  }
  loadData(){
    this.entryService.getEntry(this.id)
    .subscribe({
      next: (res) => {
        console.log(res);
        this.entry = res
        this.paidAmount = Number(res.paid) || 0
        this.dataSource= new MatTableDataSource(res.details)
        const productsByHour = [...res.detailsProduct].sort((first, second) => {
          const firstTime = new Date(first.createAt).getTime();
          const secondTime = new Date(second.createAt).getTime();

          if (firstTime !== secondTime) {
            return firstTime - secondTime;
          }

          return Number(first.id) - Number(second.id);
        });

        this.dataProductSource = new MatTableDataSource(productsByHour)
      },
      error: (e) => {
        console.log(e);
      },
      complete: () => {
       // this.router.navigate(["/entries"])
        console.log('done')
        this.loading = false
      },
    })
  }
  ngOnDestroy(): void {
    if (this.paidAmountSaveTimer) {
      clearTimeout(this.paidAmountSaveTimer)
    }
  }
  onPaidAmountChange(amount: number | null): void {
    this.paidAmount = amount
    this.paidAmountStatus = ''
    if (this.paidAmountSaveTimer) {
      clearTimeout(this.paidAmountSaveTimer)
    }

    if (amount === null || !Number.isFinite(amount) || amount < 0) {
      return
    }

    this.paidAmountSaveTimer = setTimeout(() => {
      this.paidAmountSaveTimer = undefined
      this.savePaidAmount()
    }, 1000)
  }
  savePaidAmount(): void {
    if (this.paidAmountSaveTimer) {
      clearTimeout(this.paidAmountSaveTimer)
      this.paidAmountSaveTimer = undefined
    }

    const amount = this.paidAmount
    if (amount === null || !Number.isFinite(amount) || amount < 0) {
      this.paidAmountStatus = 'Ingresa un monto igual o mayor a 0.'
      return
    }

    if (amount === Number(this.entry.paid || 0) || this.paidAmountSaving) {
      return
    }

    this.paidAmountSaving = true
    this.paidAmountStatus = 'Guardando...'
    this.entryService.update(this.entry.id, { paid: amount })
      .subscribe({
        next: (res) => {
          this.entry.paid = Number(res.paid)
          this.paidAmount = this.entry.paid
          this.paidAmountStatus = 'Guardado'
        },
        error: (error) => {
          console.error(error)
          this.paidAmountSaving = false
          this.paidAmount = Number(this.entry.paid || 0)
          this.paidAmountStatus = 'No se pudo guardar. Intenta nuevamente.'
        },
        complete: () => {
          this.paidAmountSaving = false
        }
      })
  }
  openCreateDetailDialog():void {
    const dialogRef = this.dialog.open(DetailDialog, {
      data:this.entry,
    });

    dialogRef.afterClosed().subscribe(result => {
      console.log('The dialog was closed');
      if (result) {
        this.loadData()
        this.openAlertDialog('Se adiciono el servicio correctamente')
        this.utilService.setCantCli()
      }
    });
  }
  openAlertDialog(message:string) : void {
    const dialogRef = this.dialog.open(AlertDialog, {
      data: {title: "Sauna Florida", message},
    });

    dialogRef.afterClosed().subscribe(result => {
      console.log('The dialog was closed');
    });
  }
  openCreateDetailProductDialog():void {
    const dialogRef = this.dialog.open(DetailProductDialog, {
      data:this.entry,
      width: '1080px',
      maxWidth: '96vw',
      height: '88vh',
      maxHeight: '900px',
    });

    dialogRef.afterClosed().subscribe(result => {
      console.log('The dialog was closed');
      if (result) {
        this.loadData()
        this.openAlertDialog('Se adiciono el producto correctamente')
      }
    });
  }
  getTotalCost() {
    return this.dataSource.data.map(t => t.price*t.cant).reduce((acc, value) => acc + value, 0);
  }
  getTotalCostProducts(){
    return this.dataProductSource.data.map(t => {
      return t.state === 2 ? t.price * t.cant : 0;
    }).reduce((acc, value) => acc + value, 0);
  }
  getTotalDeliveredProducts(){
    return this.dataProductSource.data.map(t => {
      return t.state === 1 ? t.price * t.cant : 0;
    }).reduce((acc, value) => acc + value, 0);
  }
  changeStateProduct(id:string,state:number){
    if (state >= 2) {
      return;
    }

    const nextState = state + 1;
    this.detailProductService.update(id,{state: nextState})
      .subscribe({
        next: (res) => {
          console.log(res);
        },
        error: (e) => {
          console.log(e);
        },
        complete: () => {
          this.loadData()
        }
    })
  }
  printDetail(){
    window.print()
  }
  changeStateEntry(){

      this.entryService.closeEntry(this.entry.id)
      .subscribe({
        next: (res) => {
          console.log(res);
        },
        error: (e) => {
          console.log(e);
        },
        complete: () => {
          this.utilService.setCantCli()
          this.router.navigate(["/entries"]);
        }
    })
  }
  openAlertExitDialog() : void {
    const dialogRef = this.dialog.open(ConfirmDialog, {
      data: {title: "Sauna Florida",message: `Seguro que el cliente ${this.entry.customer.name} esta saliendo del sauna?`},
    });

    dialogRef.afterClosed().subscribe(result => {
      console.log('The dialog was closed',this.entry.customer.name);
      if(!!result)
        this.changeStateEntry()
    });
  }
   openPromtObsDialog():void {
      const dialogRef = this.dialog.open(PromtDialog, {
        data:{ title:`Observacion: ${this.entry.customer.name}`,
         message:"Ingrese una observacion",
          cant:this.entry.observation},
      });
  
      dialogRef.afterClosed().subscribe(result => {
        if (result !== undefined) {
            console.log('The dialog was closed',result);
            this.entryService.update(this.entry.id,{observation:(result.cant as number).toString()})
          .subscribe({
            next: (res) => {
              console.log(res);
            },
            error: (e) => {
              console.log(e);
            },
            complete: () => {
              this.loadData()
            }
        })
      }
    });
    }
}
