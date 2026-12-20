import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { Linking, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { colors, type } from '../theme';
import { Button } from './Button';

export type LiveCameraHandle = { takePhoto: () => Promise<string | null> };

type Props = {
  style?: ViewStyle;
  onQr?: (data: string) => void;
};

// Back camera preview that asks for permission first. takePhoto() resolves to a local file URI.
export const LiveCamera = forwardRef<LiveCameraHandle, Props>(function LiveCamera({ style, onQr }, ref) {
  const [perm, request] = useCameraPermissions();
  const cam = useRef<CameraView>(null);

  useImperativeHandle(ref, () => ({
    takePhoto: async () => {
      const pic = await cam.current?.takePictureAsync({ quality: 0.7, skipProcessing: true });
      return pic?.uri ?? null;
    },
  }));

  if (!perm) return <View style={[styles.fill, style]} />;
  if (!perm.granted) {
    return (
      <View style={[styles.fill, styles.ask, style]}>
        <Text style={[type.heading, { color: colors.white, textAlign: 'center' }]}>Earlybird needs your camera</Text>
        <Text style={[type.small, { color: colors.nightText2, textAlign: 'center', maxWidth: 280 }]}>
          It's used to photograph your proof. Photos stay on your phone, except the TV check, which goes to Google's Gemini.
        </Text>
        <Button
          label={perm.canAskAgain ? 'Allow camera' : 'Open Settings'}
          variant="inverse"
          onPress={() => (perm.canAskAgain ? request() : Linking.openSettings())}
          style={{ alignSelf: 'stretch', marginTop: 8 }}
        />
      </View>
    );
  }
  return (
    <CameraView
      ref={cam}
      style={[styles.fill, style]}
      facing="back"
      barcodeScannerSettings={onQr ? { barcodeTypes: ['qr'] } : undefined}
      onBarcodeScanned={onQr ? (r: BarcodeScanningResult) => onQr(r.data) : undefined}
    />
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#0D0D0D' },
  ask: { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
});
