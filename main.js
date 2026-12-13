/* --- SECURITY DETERRENTS --- */
document.addEventListener('contextmenu', event => event.preventDefault());

document.onkeydown = function(e) {
  if (
    e.keyCode === 123 || 
    (e.ctrlKey && e.shiftKey && e.keyCode === 'I'.charCodeAt(0)) || 
    (e.ctrlKey && e.shiftKey && e.keyCode === 'J'.charCodeAt(0)) || 
    (e.ctrlKey && e.keyCode === 'U'.charCodeAt(0))
  ) {
    return false;
  }
};

/* --- CORE APPLICATION LOGIC --- */
document.addEventListener('DOMContentLoaded', () => {
    
    lucide.createIcons();

    // 1. Navigation Menu State
    const fullMenu = document.getElementById('fullMenu');
    const openMenuBtn = document.getElementById('openMenuBtn');
    const closeMenuBtn = document.getElementById('closeMenuBtn');

    if (openMenuBtn && fullMenu) {
      openMenuBtn.addEventListener('click', () => {
        fullMenu.classList.remove('translate-y-[-100%]');
        fullMenu.classList.add('translate-y-0');
        document.body.style.overflow = 'hidden';
      });
    }

    function closeMenu() {
      if (fullMenu) {
        fullMenu.classList.remove('translate-y-0');
        fullMenu.classList.add('translate-y-[-100%]');
        document.body.style.overflow = 'auto';
      }
    }
    if (closeMenuBtn) closeMenuBtn.addEventListener('click', closeMenu);
    document.querySelectorAll('.menu-link').forEach(link => link.addEventListener('click', closeMenu));

    // 2. Session Management & Login Modal Logic
    const loginModal = document.getElementById('loginModal');
    const loginModalContent = document.getElementById('loginModalContent');
    const headerLoginBtn = document.getElementById('headerLoginBtn');
    const menuLoginBtn = document.getElementById('menuLoginBtn');
    const closeLoginBtn = document.getElementById('closeLoginBtn');
    const loginForm = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');
    const togglePasswordBtn = document.getElementById('togglePasswordBtn');
    const passwordInput = document.getElementById('passwordInput');

    const SESSION_TIMEOUT = 6 * 60 * 60 * 1000;
    let isSessionActive = false;

    function clearLocalSession() {
      localStorage.removeItem('loginTimestamp');
      localStorage.removeItem('adminUsername');
      isSessionActive = false;
      if (headerLoginBtn) headerLoginBtn.textContent = 'Login';
      if (menuLoginBtn) menuLoginBtn.textContent = 'LOGIN';
    }

    function setActiveSessionUI(username) {
      isSessionActive = true;
      if (headerLoginBtn) headerLoginBtn.textContent = `Dashboard (${username})`;
      if (menuLoginBtn) menuLoginBtn.textContent = 'DASHBOARD';
    }

    function checkSession() {
      const loginTime = localStorage.getItem('loginTimestamp');
      const username = localStorage.getItem('adminUsername');

      if (loginTime && username && (Date.now() - parseInt(loginTime, 10) > SESSION_TIMEOUT)) {
        clearLocalSession();
      }

      fetch('/admin/api/get_users.php?action=current', {
        credentials: 'same-origin',
        cache: 'no-store'
      })
      .then(res => res.json())
      .then(data => {
        if (data && data.success && data.username) {
          localStorage.setItem('adminUsername', data.username);
          if (!localStorage.getItem('loginTimestamp')) {
            localStorage.setItem('loginTimestamp', Date.now().toString());
          }
          setActiveSessionUI(data.username);
        } else {
          clearLocalSession();
        }
      })
      .catch(() => {
        clearLocalSession();
      });
    }

    checkSession();

    // Toggle Password Visibility
    if (togglePasswordBtn && passwordInput) {
      togglePasswordBtn.addEventListener('click', () => {
        const isPassword = passwordInput.getAttribute('type') === 'password';
        passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
        togglePasswordBtn.innerHTML = isPassword 
          ? '<i data-lucide="eye-off" class="w-5 h-5"></i>' 
          : '<i data-lucide="eye" class="w-5 h-5"></i>';
        lucide.createIcons();
      });
    }

    function openLogin() {
      if (loginModal && loginModalContent) {
        loginModal.classList.remove('opacity-0', 'pointer-events-none');
        loginModalContent.classList.remove('scale-95');
        loginModalContent.classList.add('scale-100');
        closeMenu();
        document.body.style.overflow = 'hidden';
      }
    }

    function closeLogin() {
      if (loginModal && loginModalContent) {
        loginModal.classList.add('opacity-0', 'pointer-events-none');
        loginModalContent.classList.remove('scale-100');
        loginModalContent.classList.add('scale-95');
        if (loginError) loginError.classList.add('hidden');
        if (loginForm) loginForm.reset();
        
        if (passwordInput) passwordInput.setAttribute('type', 'password');
        if (togglePasswordBtn) {
          togglePasswordBtn.innerHTML = '<i data-lucide="eye" class="w-5 h-5"></i>';
          lucide.createIcons();
        }

        if (loginForm) {
          const loginBtn = loginForm.querySelector('button[type="submit"]');
          if (loginBtn) {
            loginBtn.innerHTML = 'Sign In';
            loginBtn.classList.remove('bg-green-500', 'hover:bg-green-600');
            loginBtn.classList.add('bg-brandDark', 'hover:bg-brandOrange');
          }
        }
        document.body.style.overflow = 'auto';
      }
    }

    if (headerLoginBtn) {
      headerLoginBtn.addEventListener('click', () => {
        if (isSessionActive) {
          window.location.href = 'admin/build/dashboard.html';
        } else {
          openLogin();
        }
      });
    }
    if (menuLoginBtn) {
      menuLoginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (isSessionActive) {
          window.location.href = 'admin/build/dashboard.html';
        } else {
          openLogin();
        }
      });
    }
    if (closeLoginBtn) closeLoginBtn.addEventListener('click', closeLogin);

    if (loginModal) {
      loginModal.addEventListener('click', (e) => {
        if (e.target === loginModal) {
          closeLogin();
        }
      });
    }

    if (loginForm) {
      loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const user = document.getElementById('usernameInput').value;
        const pass = document.getElementById('passwordInput').value;
        const loginBtn = e.target.querySelector('button[type="submit"]');

        if (loginError) loginError.classList.add('hidden');
        if (loginBtn) loginBtn.innerHTML = '<i data-lucide="loader-2" class="w-6 h-6 animate-spin mx-auto"></i>';
        lucide.createIcons();

        fetch('/admin/api/login.php', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: user, password: pass })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                localStorage.setItem('adminUsername', user);
                localStorage.setItem('loginTimestamp', Date.now().toString());

                if (loginBtn) {
                  loginBtn.innerHTML = 'Success! Redirecting...';
                  loginBtn.classList.replace('bg-brandDark', 'bg-green-500');
                  loginBtn.classList.replace('hover:bg-brandOrange', 'hover:bg-green-600');
                }
                
                setTimeout(() => {
                   window.location.href = 'admin/build/dashboard.html'; 
                }, 800);
            } else {
                if (loginBtn) loginBtn.innerHTML = 'Sign In';
                if (loginError) {
                  loginError.innerText = data.message || 'Invalid username or password';
                  loginError.classList.remove('hidden');
                }
            }
        })
        .catch(error => {
            console.error('Error:', error);
            if (loginBtn) loginBtn.innerHTML = 'Sign In';
            if (loginError) {
              loginError.innerText = 'Connection error. Please try again.';
              loginError.classList.remove('hidden');
            }
        });
      });
    }

    // 3. Hero Cards Parallax (Smooth cursor following) & About Gallery Marquee
    const heroCards = document.querySelectorAll('.hero-card');
    const aboutGalleryContainer = document.getElementById('aboutGalleryContainer');
    const aboutGallery = document.getElementById('aboutGallery');
    const aboutGalleryRotationWrapper = document.getElementById('aboutGalleryRotationWrapper');
    const galleryGroup = document.querySelector('.gallery-group');

    let mouseX = 0, mouseY = 0;
    let targetX = 0, targetY = 0;
    let galCurrentX = 0;
    let currentGalleryRotation = 0;

    window.addEventListener('mousemove', (e) => {
      mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      mouseY = (e.clientY / window.innerHeight) * 2 - 1;
    });

    function rafLoop() {
      // Smooth lerp to mouse cursor
      targetX += (mouseX - targetX) * 0.08;
      targetY += (mouseY - targetY) * 0.08;

      heroCards.forEach((card, index) => {
        const depth = (index + 1) * 15; 
        card.style.setProperty('--px', `${targetX * depth}px`);
        card.style.setProperty('--py', `${targetY * depth}px`);
      });

      // About Gallery Continuous Marquee + Viewport Rotation
      if (aboutGallery && aboutGalleryRotationWrapper && galleryGroup && aboutGalleryContainer) {
          galCurrentX -= 1.5; 
          const setWidth = galleryGroup.offsetWidth;
          
          if (setWidth > 0 && Math.abs(galCurrentX) >= setWidth) {
              galCurrentX += setWidth;
          }

          aboutGallery.style.transform = `translateX(${galCurrentX}px)`;

          const rect = aboutGalleryContainer.getBoundingClientRect();
          const elementCenter = rect.top + (rect.height / 2);
          const viewportCenter = window.innerHeight / 2;
          
          const distance = elementCenter - viewportCenter;
          const maxDistance = window.innerHeight / 2;
          
          let targetRot = (distance / maxDistance) * 8;
          targetRot = Math.max(-8, Math.min(8, targetRot)); 
          
          currentGalleryRotation += (targetRot - currentGalleryRotation) * 0.1;
          aboutGalleryRotationWrapper.style.transform = `rotate(${currentGalleryRotation}deg)`;
      }

      requestAnimationFrame(rafLoop);
    }
    requestAnimationFrame(rafLoop);

    // 4. Dynamic Scroll Blur Effect
    const quoteElement = document.getElementById('scrollBlurQuote');

    function updateBlurQuote() {
      if (!quoteElement) return;
      const rect = quoteElement.getBoundingClientRect();
      const distanceFromCenter = Math.abs((rect.top + rect.height / 2) - window.innerHeight / 2);
      const safeZone = window.innerHeight * 0.20; 
      const maxDistance = window.innerHeight * 0.45;
      
      let progress = Math.max(0, Math.min(distanceFromCenter > safeZone ? (distanceFromCenter - safeZone) / (maxDistance - safeZone) : 0, 1));

      quoteElement.style.filter = `blur(${(progress * 12).toFixed(2)}px)`;
      quoteElement.style.opacity = (1 - (progress * 0.65)).toFixed(2);
    }

    // 5. Sticky Branding Carousel
    const pinTrack = document.getElementById('servicesPinTrack');
    const cards = document.querySelectorAll('.service-slide-card');
    const leftItems = document.querySelectorAll('.slide-left-item');
    const rightItems = document.querySelectorAll('.slide-right-item');
    const tagItems = document.querySelectorAll('.slide-tag-item');
    let currentSlide = 0;

    function updateSlideGroup(nodeList, activeIndex) {
      nodeList.forEach((item, idx) => {
        if (idx < activeIndex) {
          item.style.transform = 'translateY(-100%)'; item.style.opacity = '0';
        } else if (idx === activeIndex) {
          item.style.transform = 'translateY(0%)'; item.style.opacity = '1';
        } else {
          item.style.transform = 'translateY(100%)'; item.style.opacity = '0';
        }
      });
    }

    function updateCardStack(activeIndex) {
      cards.forEach((card, idx) => {
        if (idx < activeIndex) {
          card.style.transform = 'translateY(150%) scale(0.9)';
          card.style.opacity = '0';
          card.style.filter = 'brightness(1)';
        } else {
          const offset = idx - activeIndex;
          card.style.transform = `translateY(-${offset * 1.5}rem) scale(${1 - offset * 0.05})`;
          card.style.opacity = '1';
          card.style.filter = `brightness(${1 - offset * 0.15})`;
        }
      });
    }

    function updateStickyServices() {
      if (!pinTrack) return;
      const trackRect = pinTrack.getBoundingClientRect();
      let scrollProgress = Math.max(0, Math.min(-trackRect.top / (trackRect.height - window.innerHeight), 0.999));
      const activeIndex = Math.floor(scrollProgress * 4); 

      if (activeIndex !== currentSlide) {
        currentSlide = activeIndex;
        updateSlideGroup(leftItems, currentSlide);
        updateSlideGroup(rightItems, currentSlide);
        updateSlideGroup(tagItems, currentSlide);
        updateCardStack(currentSlide);
      }
    }

    // 6. PROJECTS Intersection & Scroll 
    const observer = new IntersectionObserver((entries) => {
      if(entries[0].isIntersecting) {
        document.querySelectorAll('.proj-letter').forEach((letter, i) => {
          setTimeout(() => {
            letter.classList.remove('translate-y-full');
            letter.classList.add('translate-y-0');
          }, i * 60); 
        });
      }
    }, { threshold: 0.15 });
    const projectsTrack = document.getElementById('projectsTrack');
    if (projectsTrack) observer.observe(projectsTrack);

    const projTextContainer = document.getElementById('projTextContainer');
    const projYWrapper = document.getElementById('projYWrapper');
    const projXWrapper = document.getElementById('projXWrapper');
    const projCards = document.querySelectorAll('.proj-card');

    function updateProjectsSlider() {
      if (!projectsTrack) return;
      const trackRect = projectsTrack.getBoundingClientRect();
      let progress = Math.max(0, Math.min(-trackRect.top / (trackRect.height - window.innerHeight), 1));
      
      let blurProgress = Math.min(progress / 0.15, 1);
      if(projTextContainer) {
          projTextContainer.style.filter = `blur(${blurProgress * 24}px)`;
          projTextContainer.style.opacity = 1 - (blurProgress * 0.4);
      }

      let yProgress = Math.max(0, Math.min((progress - 0.05) / 0.2, 1));
      if(projYWrapper) {
          projYWrapper.style.transform = `translateY(${(1 - yProgress) * 50}vh)`;
          projYWrapper.style.opacity = yProgress;
      }

      let xProgress = Math.max(0, Math.min((progress - 0.25) / 0.75, 1));
      if(projXWrapper) {
          const maxScroll = projXWrapper.scrollWidth - window.innerWidth;
          projXWrapper.style.transform = `translateX(-${xProgress * maxScroll}px)`;
      }

      projCards.forEach(card => {
        const rect = card.getBoundingClientRect();
        const diff = (rect.left + rect.width / 2) - (window.innerWidth / 2);
        const rotateY = (diff / window.innerWidth) * 45; 
        const scale = 1 - Math.min(Math.abs(diff / window.innerWidth) * 0.2, 0.2);
        card.style.transform = `perspective(1200px) rotateY(${rotateY}deg) scale(${scale})`;
      });
    }

    const teamCards = document.querySelectorAll('.team-card');
    let highestZIndex = 40; 
    teamCards.forEach(card => {
      card.addEventListener('click', () => {
        highestZIndex += 10;
        card.style.zIndex = highestZIndex;
      });
    });

    window.addEventListener('scroll', () => {
      updateBlurQuote();
      updateStickyServices();
      updateProjectsSlider();
    }, { passive: true });

    updateBlurQuote();
    updateSlideGroup(leftItems, 0); 
    updateSlideGroup(rightItems, 0); 
    updateSlideGroup(tagItems, 0); 
    updateCardStack(0);
    updateProjectsSlider();

});