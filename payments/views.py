from django.shortcuts import render, redirect  # ← добавить redirect
from django.contrib.auth.decorators import login_required
from django.contrib import messages
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from .models import Transaction
from .forms import DepositForm, WithdrawalForm
from .integrations import BankIntegration
import json

@login_required
def deposit(request):
    """Пополнение счета"""
    if request.method == 'POST':
        form = DepositForm(request.POST, user=request.user)
        if form.is_valid():
            # ... код создания транзакции
            
            messages.success(request, 'Платеж создан. Перенаправляем на страницу оплаты...')
            return redirect('payments:payment_success')  # ← будет работать
            
        else:
            messages.error(request, 'Ошибка при создании платежа. Попробуйте еще раз.')
    else:
        form = DepositForm(user=request.user)
    
    context = {
        'form': form,
        'min_deposit': 100,
        'max_deposit': 100000,
        'title': 'Пополнение счета',
    }
    return render(request, 'payments/deposit.html', context)

# ... остальной код

@login_required
def deposit(request):
    """Пополнение счета"""
    if request.method == 'POST':
        form = DepositForm(request.POST, user=request.user)
        if form.is_valid():
            # Создание транзакции
            transaction = Transaction.objects.create(
                user=request.user,
                transaction_type='deposit',
                amount=form.cleaned_data['amount'],
                payment_method=form.cleaned_data['payment_method'],
                payment_details={
                    'card_number': form.cleaned_data.get('card_number', ''),
                    'phone': form.cleaned_data.get('phone', ''),
                    'wallet': form.cleaned_data.get('wallet', ''),
                },
                description=f"Пополнение через {form.cleaned_data['payment_method']}",
            )
            
            # Интеграция с банком (в реальном проекте здесь будет вызов API)
            bank = BankIntegration()
            bank_response = bank.create_payment(
                user_id=request.user.id,
                amount=float(form.cleaned_data['amount']),
                description=f"Пополнение счета VIP BET"
            )
            
            if bank_response and bank_response.get('success'):
                transaction.external_id = bank_response.get('payment_id', '')
                transaction.bank_response = bank_response
                transaction.save()
                
                messages.success(request, 'Платеж создан. Перенаправляем на страницу оплаты...')
                # Здесь обычно происходит редирект на страницу банка
                return render(request, 'payments/payment_redirect.html', {
                    'payment_url': bank_response.get('payment_url'),
                    'transaction': transaction,
                })
            else:
                transaction.fail(bank_response.get('error', 'Ошибка банка'))
                messages.error(request, 'Ошибка при создании платежа. Попробуйте еще раз.')
    else:
        form = DepositForm(user=request.user)
    
    context = {
        'form': form,
        'min_deposit': 100,
        'max_deposit': 100000,
        'title': 'Пополнение счета',
    }
    return render(request, 'payments/deposit.html', context)

@login_required
def withdraw(request):
    """Вывод средств"""
    if request.method == 'POST':
        form = WithdrawalForm(request.POST, user=request.user)
        if form.is_valid():
            # Создание транзакции на вывод
            transaction = Transaction.objects.create(
                user=request.user,
                transaction_type='withdrawal',
                amount=form.cleaned_data['amount'],
                payment_method=form.cleaned_data['payment_method'],
                payment_details={
                    'card_number': form.cleaned_data.get('card_number', ''),
                    'phone': form.cleaned_data.get('phone', ''),
                    'wallet': form.cleaned_data.get('wallet', ''),
                },
                description=f"Вывод средств через {form.cleaned_data['payment_method']}",
            )
            
            # Проверка минимальной суммы вывода
            if form.cleaned_data['amount'] < 100:
                messages.error(request, 'Минимальная сумма вывода - 100 ₽')
                return redirect('payments:withdraw')
            
            # Проверка максимальной суммы вывода
            if form.cleaned_data['amount'] > 50000:
                messages.error(request, 'Максимальная сумма вывода за раз - 50,000 ₽')
                return redirect('payments:withdraw')
            
            messages.success(request, 'Заявка на вывод принята. Средства будут переведены в течение 24 часов.')
            return redirect('payments:transactions')
    else:
        form = WithdrawalForm(user=request.user)
    
    context = {
        'form': form,
        'min_withdrawal': 100,
        'max_withdrawal': 50000,
        'title': 'Вывод средств',
    }
    return render(request, 'payments/withdraw.html', context)

@login_required
def transaction_history(request):
    """История транзакций"""
    transactions = Transaction.objects.filter(user=request.user).order_by('-created_at')
    
    # Фильтрация
    transaction_type = request.GET.get('type')
    if transaction_type:
        transactions = transactions.filter(transaction_type=transaction_type)
    
    context = {
        'transactions': transactions,
        'total_deposits': sum(t.amount for t in transactions.filter(transaction_type='deposit', status='completed')),
        'total_withdrawals': sum(t.amount for t in transactions.filter(transaction_type='withdrawal', status='completed')),
        'total_wins': sum(t.amount for t in transactions.filter(transaction_type='win', status='completed')),
        'title': 'История транзакций',
    }
    return render(request, 'payments/transactions.html', context)

@csrf_exempt
def bank_callback(request):
    """Callback от банковской системы"""
    if request.method == 'POST':
        try:
            data = json.loads(request.body)
            signature = request.headers.get('X-Signature', '')
            
            bank = BankIntegration()
            
            # Проверка подписи
            if not bank.verify_webhook(request.body.decode(), signature):
                return JsonResponse({'status': 'error', 'message': 'Invalid signature'}, status=400)
            
            payment_id = data.get('payment_id')
            status = data.get('status')
            amount = data.get('amount')
            
            # Поиск транзакции
            try:
                transaction = Transaction.objects.get(external_id=payment_id)
                
                if status == 'success':
                    transaction.complete(data)
                    # Уведомление пользователя (можно реализовать через WebSocket или email)
                    return JsonResponse({'status': 'success'})
                else:
                    transaction.fail(data.get('error', 'Payment failed'))
                    return JsonResponse({'status': 'error', 'message': 'Payment failed'})
                    
            except Transaction.DoesNotExist:
                return JsonResponse({'status': 'error', 'message': 'Transaction not found'}, status=404)
                
        except json.JSONDecodeError:
            return JsonResponse({'status': 'error', 'message': 'Invalid JSON'}, status=400)
    
    return JsonResponse({'status': 'error', 'message': 'Method not allowed'}, status=405)

@login_required
def payment_success(request):
    """Успешная оплата"""
    payment_id = request.GET.get('payment_id')
    
    context = {
        'payment_id': payment_id,
        'title': 'Оплата успешна',
    }
    return render(request, 'payments/success.html', context)

@login_required
def payment_fail(request):
    """Неудачная оплата"""
    error = request.GET.get('error', 'Неизвестная ошибка')
    
    context = {
        'error': error,
        'title': 'Ошибка оплаты',
    }
    return render(request, 'payments/fail.html', context)