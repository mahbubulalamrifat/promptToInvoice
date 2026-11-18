'use client';
import {Document,Page,StyleSheet,Text,View} from '@react-pdf/renderer';
import {formatDate,lineAmount,pdfMoney,totals,type Invoice} from '@/lib/invoice';
const s=StyleSheet.create({
 page:{padding:38,fontSize:10,fontFamily:'Helvetica',color:'#0f172a',backgroundColor:'#fff'},
 top:{flexDirection:'row',justifyContent:'space-between',paddingBottom:19,borderBottomWidth:1,borderBottomColor:'#e2e8f0'},
 seller:{width:'55%'},brand:{fontSize:15,fontWeight:'bold'},invoiceTitle:{fontSize:28,fontWeight:'bold',color:'#4f46e5',textAlign:'right'},
 small:{fontSize:9,color:'#64748b',marginTop:5},row:{flexDirection:'row',justifyContent:'space-between'},
 mid:{flexDirection:'row',justifyContent:'space-between',marginTop:20,marginBottom:22},
 heading:{fontSize:9,color:'#64748b',fontWeight:'bold',marginBottom:7},client:{width:'50%'},meta:{width:'43%'},
 metaRow:{flexDirection:'row',justifyContent:'space-between',marginBottom:7},
 th:{flexDirection:'row',backgroundColor:'#f1f5f9',paddingVertical:11,paddingHorizontal:8,color:'#475569',fontSize:9,fontWeight:'bold'},
 tr:{flexDirection:'row',paddingVertical:10,paddingHorizontal:8,borderBottomWidth:.5,borderBottomColor:'#e2e8f0'},
 desc:{width:'43%'},qty:{width:'19%',textAlign:'right'},rate:{width:'19%',textAlign:'right'},amount:{width:'19%',textAlign:'right'},
 totals:{width:220,marginLeft:'auto',marginTop:20},totalLine:{flexDirection:'row',justifyContent:'space-between',marginBottom:7},
 grand:{borderTopWidth:1.5,borderTopColor:'#0f172a',marginTop:8,paddingTop:12,fontSize:13,fontWeight:'bold'},
 notes:{marginTop:30,borderTopWidth:.5,borderTopColor:'#e2e8f0',paddingTop:14},paragraph:{fontSize:9,lineHeight:1.5,color:'#475569'},
 footer:{position:'absolute',bottom:22,left:38,right:38,textAlign:'center',fontSize:8,color:'#94a3b8'}
});
export function InvoicePdf({invoice:inv}:{invoice:Invoice}){
 const total=totals(inv);const money=(v:number)=>pdfMoney(v,inv.currency);
 return <Document title={`Invoice ${inv.invoice_number}`} author="PromptToInvoice"><Page size="A4" style={s.page} wrap>
  <View style={s.top}><View style={s.seller}><Text style={s.brand}>{inv.from.company_name||inv.from.name||'Your business'}</Text>{inv.from.company_name&&inv.from.name&&<Text style={s.small}>{inv.from.name}</Text>}{inv.from.email&&<Text style={s.small}>{inv.from.email}</Text>}{inv.from.address&&<Text style={s.small}>{inv.from.address}</Text>}</View>
   <View><Text style={s.invoiceTitle}>INVOICE</Text><Text style={[s.small,{textAlign:'right'}]}>{inv.invoice_number}</Text></View></View>
  <View style={s.mid}><View style={s.client}><Text style={s.heading}>BILLED TO</Text><Text style={{fontWeight:'bold'}}>{inv.to.company_name||inv.to.name||'Client not specified'}</Text>{inv.to.company_name&&inv.to.name&&<Text style={s.small}>{inv.to.name}</Text>}{inv.to.email&&<Text style={s.small}>{inv.to.email}</Text>}{inv.to.address&&<Text style={s.small}>{inv.to.address}</Text>}</View>
   <View style={s.meta}><View style={s.metaRow}><Text>Issue date</Text><Text>{formatDate(inv.issue_date)}</Text></View><View style={s.metaRow}><Text>Due date</Text><Text>{formatDate(inv.due_date)}</Text></View><View style={s.metaRow}><Text>Amount due</Text><Text>{money(total.total)}</Text></View></View></View>
  <View style={s.th} fixed><Text style={s.desc}>Description</Text><Text style={s.qty}>Qty</Text><Text style={s.rate}>Rate</Text><Text style={s.amount}>Amount</Text></View>
  {inv.items.map((item,i)=><View style={s.tr} key={i} wrap={false}><Text style={s.desc}>{item.description}</Text><Text style={s.qty}>{item.quantity} {item.unit}</Text><Text style={s.rate}>{money(item.rate)}</Text><Text style={s.amount}>{money(lineAmount(item))}</Text></View>)}
  <View style={s.totals} wrap={false}><View style={s.totalLine}><Text>Subtotal</Text><Text>{money(total.subtotal)}</Text></View>
   {inv.discount>0&&<View style={s.totalLine}><Text>Discount ({inv.discount}%)</Text><Text>-{money(total.discount)}</Text></View>}
   {inv.tax_rate>0&&<View style={s.totalLine}><Text>Tax ({inv.tax_rate}%)</Text><Text>{money(total.tax)}</Text></View>}
   <View style={[s.totalLine,s.grand]}><Text>Total due</Text><Text>{money(total.total)}</Text></View>
  </View>
  {inv.notes&&<View style={s.notes}><Text style={s.heading}>NOTES</Text><Text style={s.paragraph}>{inv.notes}</Text></View>}
  <Text style={s.footer} fixed render={({pageNumber,totalPages})=>`Invoice ${inv.invoice_number}   •   Page ${pageNumber} of ${totalPages}`}/>
 </Page></Document>;
}
