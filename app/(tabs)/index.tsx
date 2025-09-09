import React, { useState, useRef, useEffect } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Alert, FlatList } from 'react-native';
import * as Print from 'expo-print';

const INITIAL_ROWS = 7;

const PREDICTION_WORDS = [
  'Ябълки',
  'Круши',
  'Картофи',
  'Домати',
  'Краставици',
  'Моркови',
  'Лук',
  'Чесън',
  'Пипер',
  'Зеле',
];

function getInitialHeader() {
  const today = new Date();
  const formattedDate = today.toLocaleString('bg-BG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  return {
    receiverId: '',
    date: formattedDate,
  };
}

function getInitialItems(rows = INITIAL_ROWS) {
  return Array.from({ length: rows }, () => ({
    name: '',
    quantity: '',
    price: '',
    total: '',
  }));
}

function generateReceiptHTML(header, items, index) {
  const rowsHtml = items.map((item, idx) => `
    <tr>
      <td style="border:1px solid #333;text-align:center;">${idx + 1}</td>
      <td style="border:1px solid #333;">${item.name}</td>
      <td style="border:1px solid #333;text-align:center;">${item.quantity}</td>
      <td style="border:1px solid #333;text-align:center;">${item.price}</td>
      <td style="border:1px solid #333;text-align:center;">${item.total}</td>
    </tr>
  `).join('');
  const totalSum = items.reduce((sum, item) => sum + (parseFloat(item.total) || 0), 0);

  return `
    <html>
      <body>
        <h2 style="text-align:center;">КАСОВА БЕЛЕЖКА ${index + 1}</h2>
        <table style="width:100%;margin-bottom:16px;">
          <tr>
            <td><strong>Получател:</strong> ${header.receiverId}</td>
            <td><strong>Дата:</strong> ${header.date}</td>
          </tr>
        </table>
        <table style="width:100%;border-collapse:collapse;">
          <tr style="background:#eee;">
            <th style="border:1px solid #333;">№</th>
            <th style="border:1px solid #333;">Наименование на стоката</th>
            <th style="border:1px solid #333;">бр.</th>
            <th style="border:1px solid #333;">Един. цена</th>
            <th style="border:1px solid #333;">Стойност</th>
          </tr>
          ${rowsHtml}
        </table>
        <div style="text-align:right;margin-top:12px;">
          <strong>ОБЩО: ${totalSum.toFixed(2)}</strong>
        </div>
      </body>
    </html>
  `;
}

function ReceiptTable({ header, setHeader, items, setItems, index, onPrint }) {
  // Refresh date every minute
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      const formattedDate = now.toLocaleString('bg-BG', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setHeader(prev => ({ ...prev, date: formattedDate }));
    }, 60000); // 60000 ms = 1 minute
    return () => clearInterval(interval);
  }, [setHeader]);

  const [predictions, setPredictions] = useState(Array(items.length).fill([]));
  const [showPredictions, setShowPredictions] = useState(Array(items.length).fill(false));
  const debounceTimers = useRef(Array(items.length).fill(null));
  const inputRefs = useRef(Array(items.length).fill(null));

  // Add refs for quantity and price inputs
  const qtyRefs = useRef(Array(items.length).fill(null));
  const priceRefs = useRef(Array(items.length).fill(null));

  // Debounced prediction logic
  const debouncedPredict = (rowIdx, value) => {
    if (debounceTimers.current[rowIdx]) {
      clearTimeout(debounceTimers.current[rowIdx]);
    }
    debounceTimers.current[rowIdx] = setTimeout(() => {
      if (value.length >= 2) {
        const filtered = PREDICTION_WORDS.filter(w =>
          w.toLowerCase().startsWith(value.toLowerCase())
        );
        const newPredictions = [...predictions];
        newPredictions[rowIdx] = filtered;
        setPredictions(newPredictions);

        const newShow = [...showPredictions];
        newShow[rowIdx] = filtered.length > 0;
        setShowPredictions(newShow);
      } else {
        const newShow = [...showPredictions];
        newShow[rowIdx] = false;
        setShowPredictions(newShow);
      }
    }, 250); // 250ms debounce
  };

  const handleItemChange = (rowIdx, field, value) => {
    const newItems = [...items];
    newItems[rowIdx][field] = value;
    if (field === 'quantity' || field === 'price') {
      const qty = parseFloat(newItems[rowIdx].quantity) || 0;
      const prc = parseFloat(newItems[rowIdx].price) || 0;
      newItems[rowIdx].total = qty && prc ? (qty * prc).toFixed(2) : '';
    }
    setItems(newItems);

    // Debounced prediction for cellName
    if (field === 'name') {
      debouncedPredict(rowIdx, value);
    }
  };

  const handlePredictionSelect = (rowIdx, word) => {
    const newItems = [...items];
    newItems[rowIdx].name = word;
    setItems(newItems);

    const newShow = [...showPredictions];
    newShow[rowIdx] = false;
    setShowPredictions(newShow);

    // Focus next cell (quantity) in the same row
    if (qtyRefs.current[rowIdx]) {
      qtyRefs.current[rowIdx].focus();
    }
  };

  const handleKeyPress = (rowIdx, e) => {
    if (e.nativeEvent.key === 'Tab' && showPredictions[rowIdx] && predictions[rowIdx].length > 0) {
      e.preventDefault?.();
      handlePredictionSelect(rowIdx, predictions[rowIdx][0]);
    }
  };

  const clearRow = (rowIdx) => {
    const newItems = [...items];
    newItems[rowIdx] = { name: '', quantity: '', price: '', total: '' };
    setItems(newItems);
  };

  const addRow = () => {
    setItems([...items, { name: '', quantity: '', price: '', total: '' }]);
    setPredictions([...predictions, []]);
    setShowPredictions([...showPredictions, false]);
    inputRefs.current = [...inputRefs.current, null];
  };

  const totalSum = items.reduce((sum, item) => sum + (parseFloat(item.total) || 0), 0);

  return (
    <View style={styles.receiptContainer}>
      <Text style={styles.title}>КАСОВА БЕЛЕЖКА {index + 1}</Text>
      <View style={styles.headerRow}>
        <View style={styles.headerCol}>
          <Text>Получател:</Text>
          <TextInput
            style={styles.input}
            placeholder="Идент. №"
            value={header.receiverId}
            onChangeText={v => setHeader({ ...header, receiverId: v })}
          />
        </View>
        <View style={styles.headerCol}>
          <Text>Дата</Text>
          <TextInput
            style={styles.input}
            placeholder="Дата"
            value={header.date}
            onChangeText={v => setHeader({ ...header, date: v })}
          />
        </View>
      </View>
      <View style={styles.table}>
        <View style={styles.tableHeader}>
          <Text style={styles.cellNo}>№</Text>
          <Text style={styles.cellName}>Наименование на стоката</Text>
          <Text style={styles.cellQty}>кг</Text>
          <Text style={styles.cellPrice}>Един. цена</Text>
          <Text style={styles.cellTotal}>Стойност</Text>
        </View>
        {items.map((item, idx) => (
          <View style={styles.tableRow} key={idx}>
            <Text style={styles.cellNo}>{idx + 1}</Text>
            <View style={{ position: 'relative', width: 120 }}>
              <TextInput
                ref={ref => (inputRefs.current[idx] = ref)}
                style={styles.cellNameInput}
                value={item.name}
                onChangeText={v => handleItemChange(idx, 'name', v)}
                onFocus={() => {
                  if (item.name.length >= 2) {
                    const filtered = PREDICTION_WORDS.filter(w =>
                      w.toLowerCase().startsWith(item.name.toLowerCase())
                    );
                    const newPredictions = [...predictions];
                    newPredictions[idx] = filtered;
                    setPredictions(newPredictions);

                    const newShow = [...showPredictions];
                    newShow[idx] = filtered.length > 0;
                    setShowPredictions(newShow);
                  }
                }}
                onBlur={() => {
                  setTimeout(() => {
                    const newShow = [...showPredictions];
                    newShow[idx] = false;
                    setShowPredictions(newShow);
                  }, 200);
                }}
                onKeyPress={e => handleKeyPress(idx, e)}
              />
              {showPredictions[idx] && predictions[idx].length > 0 && (
                <View style={styles.predictionBox}>
                  <FlatList
                    data={predictions[idx]}
                    keyExtractor={item => item}
                    renderItem={({ item: word }) => (
                      <TouchableOpacity
                        onPress={() => handlePredictionSelect(idx, word)}
                        style={styles.predictionItem}
                      >
                        <Text>{word}</Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              )}
            </View>
            <TextInput
              ref={ref => (qtyRefs.current[idx] = ref)}
              style={styles.cellQty}
              value={item.quantity}
              keyboardType="numeric"
              onChangeText={v => handleItemChange(idx, 'quantity', v)}
              onKeyPress={e => {
                if (e.nativeEvent.key === ' ') {
                  // Insert dot when space is pressed
                  const newValue = item.quantity + '.';
                  handleItemChange(idx, 'quantity', newValue);
                  e.preventDefault?.();
                }
              }}
            />
            <TextInput
              ref={ref => (priceRefs.current[idx] = ref)}
              style={styles.cellPrice}
              value={item.price}
              keyboardType="numeric"
              onChangeText={v => handleItemChange(idx, 'price', v)}
              onKeyPress={e => {
                if (e.nativeEvent.key === ' ') {
                  // Insert dot when space is pressed
                  const newValue = item.price + '.';
                  handleItemChange(idx, 'price', newValue);
                  e.preventDefault?.();
                }
              }}
            />
            <TextInput
              style={styles.cellTotal}
              value={item.total}
              editable={false}
            />
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => clearRow(idx)}
            >
              <Text style={styles.clearBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
      <TouchableOpacity style={styles.addRowBtn} onPress={addRow}>
        <Text style={styles.addRowBtnText}>Добави ред</Text>
      </TouchableOpacity>
      <View style={styles.totalRow}>
        <Text style={styles.totalText}>ОБЩО:</Text>
        <Text style={styles.totalValue}>{totalSum.toFixed(2)}</Text>
      </View>
      <TouchableOpacity style={styles.printBtn} onPress={onPrint}>
        <Text style={styles.printBtnText}>Принтирай бележка</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function HomeScreen() {
  const [receipts, setReceipts] = useState([
    {
      header: getInitialHeader(),
      items: getInitialItems(),
    },
  ]);

  const addReceipt = () => {
    setReceipts([
      ...receipts,
      {
        header: getInitialHeader(),
        items: getInitialItems(),
      },
    ]);
  };

  const setReceiptHeader = (idx, newHeader) => {
    const updated = receipts.map((r, i) =>
      i === idx ? { ...r, header: newHeader } : r
    );
    setReceipts(updated);
  };

  const setReceiptItems = (idx, newItems) => {
    const updated = receipts.map((r, i) =>
      i === idx ? { ...r, items: newItems } : r
    );
    setReceipts(updated);
  };

  const handlePrint = async (idx) => {
    try {
      const receipt = receipts[idx];
      const html = generateReceiptHTML(receipt.header, receipt.items, idx);
      await Print.printAsync({ html });
    } catch (error) {
      Alert.alert('Грешка при принтиране', error.message);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TouchableOpacity style={styles.addReceiptBtn} onPress={addReceipt}>
        <Text style={styles.addRowBtnText}>Добави нова бележка</Text>
      </TouchableOpacity>
      {receipts.map((receipt, idx) => (
        <ReceiptTable
          key={idx}
          index={idx}
          header={receipt.header}
          setHeader={newHeader => setReceiptHeader(idx, newHeader)}
          items={receipt.items}
          setItems={newItems => setReceiptItems(idx, newItems)}
          onPrint={() => handlePrint(idx)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 12,
    backgroundColor: '#fff',
  },
  receiptContainer: {
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#bbb',
    borderRadius: 8,
    padding: 8,
    backgroundColor: '#fafafa',
  },
  title: {
    fontWeight: 'bold',
    fontSize: 22,
    alignSelf: 'center',
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
  },
  headerCol: {
    flex: 1,
    gap: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#aaa',
    borderRadius: 4,
    padding: 4,
    marginBottom: 2,
    fontSize: 14,
  },
  table: {
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 4,
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#eee',
    borderBottomWidth: 1,
    borderColor: '#333',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: '#ddd',
    alignItems: 'center',
  },
  cellNo: { width: 28, textAlign: 'center', padding: 2 },
  cellName: { width: 120, borderLeftWidth: 1, borderColor: '#ddd', padding: 2 },
  cellNameInput: { 
    width: 120, 
    borderLeftWidth: 1, 
    borderColor: '#ddd', 
    padding: 2, 
    fontSize: 14,
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  cellQty: { width: 90, borderLeftWidth: 1, borderColor: '#ddd', textAlign: 'center', padding: 2 },
  cellPrice: { width: 90, borderLeftWidth: 1, borderColor: '#ddd', textAlign: 'center', padding: 2 },
  cellTotal: { width: 90, borderLeftWidth: 1, borderColor: '#ddd', textAlign: 'center', padding: 2 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
    marginBottom: 8,
    gap: 8,
  },
  totalText: { fontWeight: 'bold', fontSize: 16 },
  totalValue: { fontWeight: 'bold', fontSize: 16 },
  clearBtn: {
    marginLeft: 4,
    backgroundColor: '#f44336',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  addRowBtn: {
    backgroundColor: '#1976d2',
    borderRadius: 4,
    padding: 8,
    alignItems: 'center',
    marginVertical: 8,
    alignSelf: 'flex-end',
  },
  addRowBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  addReceiptBtn: {
    backgroundColor: '#388e3c',
    borderRadius: 4,
    padding: 10,
    alignItems: 'center',
    marginBottom: 16,
    alignSelf: 'flex-end',
  },
  printBtn: {
    backgroundColor: '#ff9800',
    borderRadius: 4,
    padding: 8,
    alignItems: 'center',
    marginTop: 8,
    alignSelf: 'flex-end',
  },
  printBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  predictionBox: {
    position: 'absolute',
    top: 32,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#1976d2',
    zIndex: 100, // Increased zIndex for visibility
    maxHeight: 120,
    elevation: 10, // For Android shadow
    shadowColor: '#000', // For iOS shadow
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  predictionItem: {
    padding: 8,
    borderBottomWidth: 1,
    borderColor: '#eee',
    backgroundColor: '#f5f5f5',
  },
});
