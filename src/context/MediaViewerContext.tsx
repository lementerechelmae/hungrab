import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import {
  DeliveryRouteModal,
  type DeliveryRouteInfo,
} from '../components/common/DeliveryRouteModal';
import { ImageViewerModal, type ViewerImageItem } from '../components/common/ImageViewerModal';
import {
  UserProfileModal,
  type UserProfileContextInfo,
} from '../components/common/UserProfileModal';

interface MediaViewerContextValue {
  openImageViewer: (images: ViewerImageItem[], initialIndex?: number) => void;
  openSingleImage: (url: string, caption?: string) => void;
  openUserProfile: (userId: string, context?: UserProfileContextInfo) => void;
  openDeliveryRoute: (route: DeliveryRouteInfo) => void;
}

const MediaViewerContext = createContext<MediaViewerContextValue | undefined>(undefined);

export function MediaViewerProvider({ children }: { children: ReactNode }) {
  const [viewerImages, setViewerImages] = useState<ViewerImageItem[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);

  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [profileContext, setProfileContext] = useState<UserProfileContextInfo | undefined>(undefined);
  const [profileOpen, setProfileOpen] = useState(false);

  const [routeInfo, setRouteInfo] = useState<DeliveryRouteInfo | null>(null);
  const [routeOpen, setRouteOpen] = useState(false);

  const openImageViewer = useCallback((images: ViewerImageItem[], initialIndex = 0) => {
    const valid = images.filter((i) => Boolean(i.url));
    if (valid.length === 0) return;
    setViewerImages(valid);
    setViewerIndex(Math.min(Math.max(0, initialIndex), valid.length - 1));
    setViewerOpen(true);
  }, []);

  const openSingleImage = useCallback(
    (url: string, caption?: string) => {
      if (!url) return;
      openImageViewer([{ url, caption }], 0);
    },
    [openImageViewer]
  );

  const openUserProfile = useCallback((userId: string, context?: UserProfileContextInfo) => {
    if (!userId) return;
    setProfileUserId(userId);
    setProfileContext(context);
    setProfileOpen(true);
  }, []);

  const openDeliveryRoute = useCallback((route: DeliveryRouteInfo) => {
    setRouteInfo(route);
    setRouteOpen(true);
  }, []);

  return (
    <MediaViewerContext.Provider
      value={{ openImageViewer, openSingleImage, openUserProfile, openDeliveryRoute }}
    >
      {children}
      <UserProfileModal
        open={profileOpen}
        userId={profileUserId}
        context={profileContext}
        onClose={() => setProfileOpen(false)}
        onViewImages={openImageViewer}
        onOpenDeliveryRoute={openDeliveryRoute}
      />
      <DeliveryRouteModal
        open={routeOpen}
        routeInfo={routeInfo}
        onClose={() => setRouteOpen(false)}
      />
      <ImageViewerModal
        open={viewerOpen}
        images={viewerImages}
        initialIndex={viewerIndex}
        onClose={() => setViewerOpen(false)}
      />
    </MediaViewerContext.Provider>
  );
}

export function useMediaViewer() {
  const ctx = useContext(MediaViewerContext);
  if (!ctx) throw new Error('useMediaViewer must be used inside MediaViewerProvider');
  return ctx;
}
